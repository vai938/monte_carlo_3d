import { ControllerProvider } from './app/context';
import { Controls, RunActions } from './components/Controls';
import { ConvergenceCharts } from './components/ConvergenceCharts';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Method, PAPER, PAPER_URL } from './components/Method';
import { Readout } from './components/Readout';
import { SampleView } from './components/SampleView';

const SOURCE_URL = 'https://github.com/vai938/monte_carlo_3d';

export default function App() {
  return (
    <ControllerProvider>
      <a className="skip-link" href="#controls">
        Skip to controls
      </a>

      <header className="masthead">
        <div className="masthead-title">
          <h1>Estimating π by random sampling in three dimensions</h1>
          <p>
            A Monte Carlo instrument. Points are drawn at random, sorted into inside and outside, and the ratio
            converges on π.
          </p>
        </div>
        <nav className="masthead-links" aria-label="Related">
          <a href={PAPER_URL} rel="noopener">
            Paper, Int. J. Appl. Comput. Math. ({PAPER.year})
          </a>
          <a href={SOURCE_URL} rel="noopener">
            Source on GitHub
          </a>
        </nav>
      </header>

      <main>
        <div className="bench">
          <ErrorBoundary label="3D view">
            <SampleView />
          </ErrorBoundary>
          <div className="panel" id="controls">
            <Readout actions={<RunActions />} />
            <Controls />
          </div>
        </div>

        <ErrorBoundary label="convergence charts">
          <ConvergenceCharts />
        </ErrorBoundary>

        <Method />
      </main>

      <footer className="colophon">
        <p>
          Vaibhav Thapliyal. Built with React, TypeScript and three.js.{' '}
          <a href={SOURCE_URL} rel="noopener">
            Source
          </a>
        </p>
      </footer>
    </ControllerProvider>
  );
}
