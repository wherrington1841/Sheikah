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
            Budget App
          </Link>
          <Link
            to="/research"
            className="w-full py-4 bg-sheikah-card border border-sheikah-border text-sheikah-text font-medium rounded-lg hover:bg-sheikah-card/80 transition-colors text-center text-lg"
          >
            Research Page
          </Link>
          <Link
            to="/calendar"
            className="w-full py-4 bg-sheikah-accent/20 border border-sheikah-accent/50 text-sheikah-accent font-medium rounded-lg hover:bg-sheikah-accent/35 hover:text-white transition-all duration-300 text-center text-lg glow-button"
          >
            Calendar App
          </Link>
        </div>
      </div>
    </div>
  )
}

export default PortalPage
