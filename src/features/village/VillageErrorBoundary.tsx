import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  onFallback: () => void;
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class VillageErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    this.props.onFallback();
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}
