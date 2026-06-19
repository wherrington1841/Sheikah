import { useState, useRef, useEffect, useMemo } from 'react';
import { ArrowLeft, Send, Sparkles, AlertCircle } from 'lucide-react';
import { chatRefine, generateCurriculum } from '../../utils/researchStorage';
import { formatMessageText } from '../../utils/textFormatter';

function DefineChat({ project, onBack, onCurriculumGenerated, onUpdateProject }) {
  const [messages, setMessages] = useState(project.messages || []);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  const chatContainerRef = useRef(null);

  // Scroll to bottom of the chat container without scrolling the main window
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  // Initial message if empty
  useEffect(() => {
    if (messages.length === 0) {
      setIsSending(true);
      const initialUserPrompt = `I want to research: ${project.topic}`;

      const setupInitialChat = async () => {
        try {
          const refinedReply = await chatRefine(project.topic, [
            { sender: 'user', text: initialUserPrompt, timestamp: new Date().toISOString() }
          ]);

          const newMessages = [
            { sender: 'assistant', text: refinedReply, timestamp: new Date().toISOString() }
          ];
          setMessages(newMessages);

          // Save initial message to Sheets database
          onUpdateProject({
            ...project,
            messages: newMessages,
            lastActiveDate: new Date().toISOString()
          });
        } catch (err) {
          setError(err.message || 'Failed to start conversation. Please check your API key.');
        } finally {
          setIsSending(false);
        }
      };

      setupInitialChat();
    }
  }, [messages.length, project, onUpdateProject]);

  // Parse if ready to generate
  const isReadyToGenerate = useMemo(() => {
    if (messages.length === 0) return false;
    const lastMsg = messages[messages.length - 1];
    return lastMsg.sender === 'assistant' && lastMsg.text.includes('[READY_TO_GENERATE]');
  }, [messages]);



  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || isSending) return;

    const userText = input.trim();
    setInput('');
    setError('');

    const newMessages = [...messages, { sender: 'user', text: userText, timestamp: new Date().toISOString() }];
    setMessages(newMessages);
    setIsSending(true);

    try {
      const responseText = await chatRefine(project.topic, newMessages);

      const finalMessages = [...newMessages, { sender: 'assistant', text: responseText, timestamp: new Date().toISOString() }];
      setMessages(finalMessages);

      // Save messages to DB
      onUpdateProject({
        ...project,
        messages: finalMessages,
        lastActiveDate: new Date().toISOString()
      });
    } catch (err) {
      setError(err.message || 'Error communicating with assistant.');
      // Remove last user message on failure to allow retry
      setMessages(messages);
    } finally {
      setIsSending(false);
    }
  };

  const handleBuildCurriculum = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setError('');

    try {
      // Call endpoint to generate JSON
      const curriculum = await generateCurriculum(project.topic, messages);

      // Update local storage and DB status
      const updatedProject = {
        ...project,
        status: 'curriculum_ready',
        curriculum: curriculum.map((topic, index) => ({
          id: `topic_${index + 1}_${Date.now()}`,
          title: topic.title,
          description: topic.description,
          outline: topic.outline,
          status: index === 0 ? 'available' : 'locked', // Unlock the first chapter
          conversation: []
        })),
        lastActiveDate: new Date().toISOString()
      };

      onCurriculumGenerated(updatedProject);
    } catch (err) {
      setError(err.message || 'Failed to generate curriculum. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 lg:h-[650px] bg-white border-y lg:border border-slate-200 rounded-none lg:rounded-xl overflow-hidden shadow-none lg:shadow-sm">
      {/* Top Header */}
      <div className="flex items-center justify-between px-4 md:px-6 py-3.5 md:py-4 border-b border-slate-100 bg-white flex-shrink-0 gap-3">
        <div className="flex items-center space-x-3 min-w-0 flex-1">
          <button
            onClick={onBack}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-50 flex-shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h3 className="font-bold text-slate-800 text-sm md:text-base leading-tight truncate">
              Scoping: {project.topic}
            </h3>
            <p className="text-slate-500 text-xs mt-0.5 truncate">Scoping Roadmap with Gemini Guide</p>
          </div>
        </div>

        {/* Generate Button available early or when LLM flags ready */}
        <button
          onClick={handleBuildCurriculum}
          disabled={isGenerating || messages.length < 2}
          title={isGenerating ? 'Forging Roadmap...' : 'Generate Roadmap'}
          aria-label="Generate Roadmap"
          className={`flex items-center justify-center p-2.5 rounded-lg transition-all flex-shrink-0 ${isReadyToGenerate
              ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-100 animate-pulse'
              : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
            } disabled:opacity-50`}
        >
          <Sparkles className={`w-5 h-5 ${isReadyToGenerate ? 'text-white' : 'text-blue-500'} ${isGenerating ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Messages Log */}
      <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-slate-50/50">
        {messages.map((msg, index) => {
          const isUser = msg.sender === 'user';
          return (
            <div
              key={index}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] md:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${isUser
                  ? 'bg-blue-600 text-white rounded-tr-none'
                  : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none shadow-sm'
                  }`}
              >
                <p className="whitespace-pre-wrap leading-relaxed">
                  {formatMessageText(msg.text)}
                </p>
                <span className={`text-[10px] block mt-1 text-right ${isUser ? 'text-blue-200' : 'text-slate-400'}`}>
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm flex space-x-1 items-center">
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center space-x-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg p-3">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Scoping Chat Input Form */}
      <form onSubmit={handleSend} className="p-3 md:p-4 border-t border-slate-100 bg-white flex items-center space-x-3 flex-shrink-0">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your learning level, baseline knowledge, or ask a question..."
          className="flex-1 px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base md:text-sm"
          disabled={isSending || isGenerating}
        />
        <button
          type="submit"
          disabled={isSending || isGenerating || !input.trim()}
          className="p-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg transition-colors flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

export default DefineChat;
