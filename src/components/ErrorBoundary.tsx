import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Short name of the part of the page this boundary protects. */
  label: string;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`${this.props.label} failed to render`, error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="panel-error" role="alert">
          <p>The {this.props.label} could not be displayed. Reload the page to try again.</p>
        </div>
      );
    }
    return this.props.children;
  }
}
