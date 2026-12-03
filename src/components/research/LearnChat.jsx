import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Send, CheckCircle, GraduationCap, AlertCircle, HelpCircle } from 'lucide-react';
import { chatLearn } from '../../utils/researchStorage';
import { formatMessageText } from '../../utils/textFormatter';

function LearnChat({ project, subtopic, onBack, onStartQuiz, onUpdateProject }) {
  const [messages, setMessages] = useState(subtopic.conversation || []);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' or 'roadmap' on mobile

  const chatContainerRef = useRef(null);

  // Scroll to bottom or smooth scroll to the top of new assistant responses
  useEffect(() => {
    if (!chatContainerRef.current || messages.length === 0) return;

    const lastIndex = messages.length - 1;
    const lastMessage = messages[lastIndex];

    if (lastMessage.sender === 'assistant' && lastIndex > 0) {
      const timer = setTimeout(() => {
        const element = document.getElementById(`msg-${lastIndex}`);
        if (element && chatContainerRef.current) {
          chatContainerRef.current.scrollTo({
            top: element.offsetTop - 24,
            behavior: 'smooth'
          });
        }
      }, 50);
      return () => clearTimeout(timer);
    } else {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  // Initial welcome message from tutor if empty
  useEffect(() => {
    if (messages.length === 0) {
      setIsSending(true);
      const setupInitialWelcome = async () => {
        try {
          const response = await chatLearn(
            project.topic,
            subtopic.title,
            subtopic.outline,
            [{ sender: 'user', text: `Hi, let's start studying the subtopic: ${subtopic.title}. Please introduce the first concept from our outline.`, timestamp: new Date().toISOString() }]
          );
          const reply = response.reply;
          const completedModules = response.completedModules || [];

          const initialMessages = [
            { sender: 'assistant', text: reply, timestamp: new Date().toISOString() }
          ];
          setMessages(initialMessages);

          // Save to Sheets DB
          const updatedCurriculum = project.curriculum.map(ch => {
            if (ch.id === subtopic.id) {
              const updatedOutline = (ch.outline || []).map(item => {
                const isObject = typeof item === 'object' && item !== null;
                const moduleName = isObject ? item.module : item;
                const isCompleted = completedModules.includes(moduleName);
                if (isObject) {
                  return { ...item, completed: isCompleted };
                }
                return { module: item, completed: isCompleted };
              });
              return { ...ch, outline: updatedOutline, conversation: initialMessages };
            }
            return ch;
          });
          onUpdateProject({
            ...project,
            curriculum: updatedCurriculum,
            lastActiveDate: new Date().toISOString()
          });
        } catch (err) {
          setError(err.message || 'Failed to initialize lesson room.');
        } finally {
          setIsSending(false);
        }
      };

      setupInitialWelcome();
    }
  }, [messages.length, project, subtopic, onUpdateProject]);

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
      const response = await chatLearn(
        project.topic,
        subtopic.title,
        subtopic.outline,
        newMessages
      );
      const reply = response.reply;
      const completedModules = response.completedModules || [];

      const finalMessages = [...newMessages, { sender: 'assistant', text: reply, timestamp: new Date().toISOString() }];
      setMessages(finalMessages);

      // Save to Sheets DB
      const updatedCurriculum = project.curriculum.map(ch => {
        if (ch.id === subtopic.id) {
          const updatedOutline = (ch.outline || []).map(item => {
            const isObject = typeof item === 'object' && item !== null;
            const moduleName = isObject ? item.module : item;
            const isCompleted = completedModules.includes(moduleName);
            if (isObject) {
              return { ...item, completed: isCompleted || item.completed };
            }
            return { module: item, completed: isCompleted };
          });
          return { ...ch, outline: updatedOutline, conversation: finalMessages };
        }
        return ch;
      });
      onUpdateProject({
        ...project,
        curriculum: updatedCurriculum,
        lastActiveDate: new Date().toISOString()
      });
    } catch (err) {
      setError(err.message || 'Error communicating with study assistant.');
      setMessages(messages); // reset user message on fail
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 gap-4 lg:gap-0">
      {/* Mobile Tab Navigation */}
      <div className="lg:hidden flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-shrink-0 items-stretch">
        <button
          type="button"
          onClick={onBack}
          className="flex-shrink-0 px-4 py-3 flex items-center justify-center border-r border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`flex-1 py-3 text-center text-sm font-semibold border-b-2 transition-all ${activeTab === 'chat'
              ? 'border-blue-600 dark:border-blue-400 text-blue-600 dark:text-blue-400 font-bold'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
        >
          Study Chat
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('roadmap')}
          className={`flex-1 py-3 text-center text-sm font-semibold border-b-2 transition-all ${activeTab === 'roadmap'
              ? 'border-blue-600 dark:border-blue-400 text-blue-600 dark:text-blue-400 font-bold'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
        >
          Roadmap Checklist
        </button>
      </div>

      {/* Main Grid split layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-6 items-stretch">

        {/* Left pane: Learning Chat (col-span-8) */}
        <div className={`lg:col-span-8 flex flex-col bg-white dark:bg-slate-900 border-b lg:border border-slate-200 dark:border-slate-800 rounded-none lg:rounded-xl overflow-hidden shadow-none lg:shadow-sm min-h-0 flex-1 ${activeTab === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}>
          {/* Chat Window Header (Desktop-Only) */}
          <div className="hidden lg:flex items-center space-x-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex-shrink-0">
            <button
              onClick={onBack}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-sm md:text-base font-bold text-slate-800 dark:text-slate-100 leading-tight">
                Study Room: {subtopic.title}
              </h2>
              <p className="text-slate-450 dark:text-slate-400 text-[10px] md:text-xs mt-0.5">Topic: {project.topic}</p>
            </div>
          </div>

          {/* Chat messages */}
          <div ref={chatContainerRef} className="relative flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-slate-50/50 dark:bg-slate-950/60">
            {messages.map((msg, index) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={index}
                  id={`msg-${index}`}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] md:max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${isUser
                        ? 'bg-blue-600 text-white rounded-tr-none'
                        : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-tl-none shadow-sm'
                      }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{formatMessageText(msg.text)}</p>
                    <span className={`text-[10px] block mt-1 text-right ${isUser ? 'text-blue-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex justify-start">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm flex space-x-1 items-center">
                  <div className="w-1.5 h-1.5 bg-slate-400 dark:bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                  <div className="w-1.5 h-1.5 bg-slate-400 dark:bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                  <div className="w-1.5 h-1.5 bg-slate-400 dark:bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center space-x-2 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/30 rounded-lg p-3">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Form input */}
          <form onSubmit={handleSend} className="p-3 md:p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center space-x-3 flex-shrink-0">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question, write a response, or say 'ready for the next concept'..."
              className="flex-1 px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base md:text-sm"
              disabled={isSending}
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="p-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-600/40 text-white rounded-lg transition-colors flex items-center justify-center"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Right pane: Outline Sidebar (col-span-4) */}
        <div className={`lg:col-span-4 bg-white dark:bg-slate-900 rounded-none lg:rounded-xl border-b lg:border border-slate-200 dark:border-slate-800 shadow-none lg:shadow-sm p-5 md:p-6 flex flex-col justify-between overflow-y-auto min-h-0 flex-1 ${activeTab === 'roadmap' ? 'flex' : 'hidden lg:flex'
          }`}>
          <div className="space-y-4">
            {/* Module Title and Description */}
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Current Module</span>
              <h2 className="text-base font-extrabold text-slate-800 dark:text-slate-100 mt-1 leading-snug">{subtopic.title}</h2>
              {subtopic.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">{subtopic.description}</p>
              )}
            </div>

            <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Lesson Roadmap Checklist</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Your tutor guides the study session through these items. Once covered, take the chapter quiz to test your mastery!
            </p>
            <ul className="space-y-3.5 pt-2">
              {subtopic.outline?.map((item, idx) => {
                const isObject = typeof item === 'object' && item !== null;
                const moduleName = isObject ? item.module : item;
                const coreConcepts = isObject ? item.coreConcepts : null;
                const isCompleted = isObject ? !!item.completed : false;

                return (
                  <li key={idx} className="space-y-1">
                    <div className="flex items-start space-x-3 text-slate-800 dark:text-slate-100 text-sm font-semibold">
                      <CheckCircle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
                        isCompleted ? 'text-green-500 dark:text-green-400' : 'text-slate-300 dark:text-slate-600'
                      }`} />
                      <span>{moduleName}</span>
                    </div>
                    {coreConcepts && Array.isArray(coreConcepts) && (
                      <ul className="pl-7 space-y-1 border-l border-slate-100 dark:border-slate-800 ml-2">
                        {coreConcepts.map((concept, cIdx) => (
                          <li key={cIdx} className="text-xs text-slate-500 dark:text-slate-400 list-disc list-inside">
                            {concept}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 rounded-lg p-4 space-y-3 mt-6 flex-shrink-0">
            <div className="flex items-center space-x-2 text-slate-700 dark:text-slate-200 font-semibold text-xs uppercase tracking-wider">
              <HelpCircle className="w-4 h-4 text-blue-500 dark:text-blue-400" />
              <span>Ready for validation?</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              You can jump to the evaluation at any time. The quiz consists of 5 short-answer questions.
            </p>
            <button
              onClick={onStartQuiz}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
            >
              Take Quiz
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LearnChat;
