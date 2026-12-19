import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Shown instead of the 3D scene if it fails. Defaults to nothing (the page background stays). */
  fallback?: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Keeps a 3D scene's failure inside the scene. WebGL can be missing, blocked, or lost when the
 * GPU runs short of memory or resets; three.js and the post-processing pass then throw (for
 * example "Cannot read properties of null (reading 'alpha')"). Without this boundary one broken
 * canvas takes down the whole app; with it, the scene is simply replaced by `fallback`.
 */
export class WebGLBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn('[3d] scene disabled after a WebGL error:', error.message, info.componentStack);
  }

  render(): ReactNode {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
