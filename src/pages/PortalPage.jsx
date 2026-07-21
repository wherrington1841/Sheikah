import { Link } from 'react-router-dom'

function PortalPage() {
  return (
    <div className="bg-sheikah-bg sheikah-pattern min-h-screen text-sheikah-text flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full text-center space-y-8">
        <h1 className="text-3xl font-bold tracking-wider text-sheikah-accent">
          System Portal
        </h1>
        <div className="flex flex-col space-y-4">
          <Link
            to="/budget"
            className="w-full py-4 bg-sheikah-accent text-white font-medium rounded-lg hover:bg-sheikah-accent/90 transition-colors text-center text-lg"
          >
            Budget
          </Link>
          <Link
            to="/research"
            className="w-full py-4 bg-sheikah-card border border-sheikah-border text-sheikah-text font-medium rounded-lg hover:bg-sheikah-card/80 transition-colors text-center text-lg"
          >
            Research
          </Link>
          <Link
            to="/calendar"
            className="w-full py-4 bg-sheikah-accent/20 border border-sheikah-accent/50 text-sheikah-accent font-medium rounded-lg hover:bg-sheikah-accent/35 hover:text-white transition-all duration-300 text-center text-lg glow-button"
          >
            Calendar
          </Link>
          <Link
            to="/journal"
            className="w-full py-4 bg-cyan-950/40 border border-cyan-500/50 text-cyan-400 font-medium rounded-lg hover:bg-cyan-900/60 hover:text-cyan-200 transition-all duration-300 text-center text-lg glow-button"
          >
            Journal App
          </Link>
          <Link
            to="/todo"
            className="w-full py-4 bg-teal-950/40 border border-teal-500/50 text-teal-400 font-medium rounded-lg hover:bg-teal-900/60 hover:text-teal-200 transition-all duration-300 text-center text-lg glow-button"
          >
            Todo App
          </Link>
          <Link
            to="/shopping"
            className="w-full py-4 bg-emerald-950/40 border border-emerald-500/50 text-emerald-400 font-medium rounded-lg hover:bg-emerald-900/60 hover:text-emerald-200 transition-all duration-300 text-center text-lg glow-button"
          >
            Shopping List
          </Link>
          <Link
            to="/control"
            className="w-full py-4 bg-slate-950/40 border border-slate-500/50 text-slate-400 font-medium rounded-lg hover:bg-slate-900/60 hover:text-slate-200 transition-all duration-300 text-center text-lg glow-button"
          >
            Control Panel
          </Link>
          <Link
            to="/stremio"
            className="w-full py-4 bg-purple-950/40 border border-purple-500/50 text-purple-400 font-medium rounded-lg hover:bg-purple-900/60 hover:text-purple-200 transition-all duration-300 text-center text-lg glow-button"
          >
            Stremio Addon
          </Link>
        </div>
      </div>
    </div>
  )
}

export default PortalPage
