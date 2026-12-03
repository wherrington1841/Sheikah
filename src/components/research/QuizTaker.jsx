import { useState, useEffect } from 'react';
import { ArrowLeft, Loader2, Award, CheckCircle, XCircle, RefreshCw, ChevronRight, HelpCircle } from 'lucide-react';
import { generateQuiz, gradeQuiz, saveProject } from '../../utils/researchStorage';
import { formatMessageText } from '../../utils/textFormatter';

function QuizTaker({ project, subtopic, onBack, onUpdateProject, isReviewOnly }) {
  const quizSize = project.settings?.quizSize || parseInt(localStorage.getItem('research_quiz_size') || '5', 10);
  const [questions, setQuestions] = useState(subtopic.quiz?.questions || []);
  const [answers, setAnswers] = useState(() => {
    if (isReviewOnly && subtopic.quiz?.answers) {
      return subtopic.quiz.answers;
    }
    const len = subtopic.quiz?.questions?.length || questions.length || quizSize;
    return Array(len).fill('');
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [gradeReport, setGradeReport] = useState(
    (isReviewOnly && subtopic.quiz?.score !== undefined) ? subtopic.quiz : null
  );
  const [error, setError] = useState('');

  // 1. Load or Generate questions
  useEffect(() => {
    if (questions.length === 0 && !isReviewOnly) {
      setIsLoading(true);
      setError('');

      const fetchQuestions = async () => {
        try {
          const generatedQs = await generateQuiz(subtopic.title, subtopic.outline, quizSize);
          setQuestions(generatedQs);
          setAnswers(Array(generatedQs.length).fill(''));

          // Save generated questions to project state
          const updatedCurriculum = project.curriculum.map(ch =>
            ch.id === subtopic.id ? { ...ch, quiz: { ...ch.quiz, questions: generatedQs } } : ch
          );
          onUpdateProject({
            ...project,
            curriculum: updatedCurriculum
          });
        } catch (err) {
          setError(err.message || 'Failed to generate quiz. Please retry.');
        } finally {
          setIsLoading(false);
        }
      };

      fetchQuestions();
    }
  }, [questions.length, subtopic, project, onUpdateProject, isReviewOnly, quizSize]);

  const handleAnswerChange = (index, value) => {
    const newAnswers = [...answers];
    newAnswers[index] = value;
    setAnswers(newAnswers);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isGrading) return;

    // Check if any answers are empty
    if (answers.some(ans => !ans.trim())) {
      alert(`Please provide an answer to all ${questions.length} questions before submitting.`);
      return;
    }

    setIsGrading(true);
    setError('');

    try {
      const evaluation = await gradeQuiz(subtopic.title, subtopic.outline, questions, answers);

      // Compute project updates based on evaluation pass/fail status
      const pass = evaluation.passed;

      // Update this subtopic's status and quiz details
      let updatedCurriculum = project.curriculum.map(ch => {
        if (ch.id === subtopic.id) {
          return {
            ...ch,
            status: pass ? 'completed' : 'available', // Mark complete if passed, keep available if failed
            quiz: {
              questions,
              answers,
              score: evaluation.score,
              passed: pass,
              feedback: evaluation.feedback,
              generalComments: evaluation.generalComments,
              gradedAt: new Date().toISOString()
            }
          };
        }
        return ch;
      });

      // Unlock next subtopic if they passed
      if (pass) {
        const currentIdx = project.curriculum.findIndex(ch => ch.id === subtopic.id);
        if (currentIdx !== -1 && currentIdx < project.curriculum.length - 1) {
          const nextSub = project.curriculum[currentIdx + 1];
          // Update status of next subtopic from locked to available
          updatedCurriculum = updatedCurriculum.map(ch =>
            ch.id === nextSub.id && ch.status === 'locked' ? { ...ch, status: 'available' } : ch
          );
        }
      }

      // Check if entire project is complete
      const allDone = updatedCurriculum.every(ch => ch.status === 'completed');
      const finalProjectStatus = allDone ? 'completed' : 'in_progress';

      const finalProject = {
        ...project,
        status: finalProjectStatus,
        curriculum: updatedCurriculum,
        lastActiveDate: new Date().toISOString()
      };

      setGradeReport(evaluation);
      onUpdateProject(finalProject);
    } catch (err) {
      setError(err.message || 'Error occurred while grading quiz.');
    } finally {
      setIsGrading(false);
    }
  };

  const handleRetry = () => {
    // Clear state
    setQuestions([]);
    setAnswers(Array(quizSize).fill(''));
    setGradeReport(null);
    setError('');

    // Save cleared state to project
    const updatedCurriculum = project.curriculum.map(ch => {
      if (ch.id === subtopic.id) {
        return {
          ...ch,
          status: 'available',
          quiz: undefined
        };
      }
      return ch;
    });

    onUpdateProject({
      ...project,
      curriculum: updatedCurriculum
    });
  };

  // ================= VIEW A: LOADING SCREEN =================
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
        <Loader2 className="w-10 h-10 text-blue-500 dark:text-blue-400 animate-spin" />
        <h3 className="font-bold text-slate-800 dark:text-slate-100 mt-4">Generating Quiz Questions</h3>
        <p className="text-slate-500 dark:text-slate-400 text-xs text-center mt-1 max-w-xs">
          Gemini is writing {quizSize} short-answer questions customized to test concepts in this chapter.
        </p>
      </div>
    );
  }

  // ================= VIEW B: GRADING SCREEN =================
  if (isGrading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
        <Loader2 className="w-10 h-10 text-green-500 dark:text-green-400 animate-spin" />
        <h3 className="font-bold text-slate-800 dark:text-slate-100 mt-4">Evaluating Answers</h3>
        <p className="text-slate-500 dark:text-slate-400 text-xs text-center mt-1 max-w-xs">
          The grading engine is checking your responses against the outline concepts.
        </p>
      </div>
    );
  }

  // ================= VIEW C: RESULTS REPORT =================
  if (gradeReport) {
    const passed = gradeReport.passed;
    return (
      <div className="space-y-6">
        {/* Results Banner Header */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-start space-x-3 w-full md:w-auto">
            <button
              onClick={onBack}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 flex-shrink-0 mt-0.5"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Quiz Report: {subtopic.title}</h2>
              <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">Evaluation complete</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto md:justify-end">
            <div className={`flex items-center space-x-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${passed
              ? 'bg-green-50 dark:bg-green-500/15 text-green-700 dark:text-green-400 border-green-200 dark:border-green-500/30'
              : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/30'
              }`}>
              {passed ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
              <span>{passed ? 'Quiz Passed' : 'Quiz Failed'}</span>
            </div>

            <div className="flex items-center space-x-1 font-bold text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1 rounded-lg">
              <Award className="w-4 h-4 text-yellow-500 dark:text-yellow-400" />
              <span>Score: {gradeReport.score} / {questions.length}</span>
            </div>
          </div>
        </div>

        {/* General Feedback Box */}
        {gradeReport.generalComments && (
          <div className="bg-blue-50/50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/30 rounded-xl p-5 space-y-1.5">
            <h4 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Tutor Evaluation Summary</h4>
            <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">{formatMessageText(gradeReport.generalComments)}</p>
          </div>
        )}

        {/* Individual Questions Breakdown */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Question Feedback Details</h3>
          {gradeReport.feedback?.map((item, idx) => (
            <div key={idx} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
              <div className="flex items-start justify-between p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/40">
                <div className="space-y-1 pr-4">
                  <span className="text-xs font-bold text-slate-400 dark:text-slate-500">Question {idx + 1}</span>
                  <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm">{item.question}</p>
                </div>
                {item.correct ? (
                  <CheckCircle className="w-6 h-6 text-green-500 dark:text-green-400 flex-shrink-0" />
                ) : (
                  <XCircle className="w-6 h-6 text-red-500 dark:text-red-400 flex-shrink-0" />
                )}
              </div>

              <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs md:text-sm">
                <div className="space-y-2">
                  <div>
                    <span className="text-xs font-bold text-slate-400 dark:text-slate-500 block uppercase">Your Response</span>
                    <p className="text-slate-700 dark:text-slate-300 mt-0.5 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded border border-slate-100 dark:border-slate-700 italic leading-relaxed">
                      {item.userAnswer || '(No response)'}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-400 dark:text-slate-500 block uppercase">Expected Core Concept</span>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                      {item.idealConcept}
                    </p>
                  </div>
                </div>

                <div className="border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 pt-3 md:pt-0 md:pl-4">
                  <span className="text-xs font-bold text-slate-400 dark:text-slate-500 block uppercase">Grader Feedback</span>
                  <p className="text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {formatMessageText(item.gradeComments)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Actions */}
        <div className="flex justify-end space-x-3 pt-2">
          {!passed && !isReviewOnly && (
            <button
              onClick={handleRetry}
              className="flex items-center space-x-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry Quiz</span>
            </button>
          )}
          <button
            onClick={onBack}
            className="px-5 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold rounded-lg transition-colors"
          >
            Back to Project Roadmap
          </button>
        </div>
      </div>
    );
  }

  // ================= VIEW D: ACTIVE QUIZ FORM =================
  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Quiz Header */}
      <div className="flex items-start justify-between bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-start space-x-3 w-full">
          <button
            type="button"
            onClick={onBack}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 flex-shrink-0 mt-0.5"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Chapter validation: {subtopic.title}</h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">Provide {questions.length} short-answers below</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center space-x-2 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/30 rounded-lg p-3">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Questions mapping */}
      <div className="space-y-6">
        {questions.map((question, index) => (
          <div key={index} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <div className="flex items-start space-x-3">
              <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
                {index + 1}
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm md:text-base leading-relaxed">
                {question}
              </p>
            </div>
            <textarea
              value={answers[index]}
              onChange={(e) => handleAnswerChange(index, e.target.value)}
              placeholder="Explain the concept clearly in 1-3 sentences..."
              rows="3"
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base md:text-sm"
              required
            ></textarea>
          </div>
        ))}
      </div>

      {/* Form Submission */}
      <div className="flex justify-end space-x-3 pt-2">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold rounded-lg transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={answers.some(ans => !ans.trim())}
          className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-600/40 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
        >
          Submit Answers
        </button>
      </div>
    </form>
  );
}

export default QuizTaker;
