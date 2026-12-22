import { Component, render, type ComponentChildren } from 'preact';
import './styles.css';
import { isTauri, windowKind } from './bridge';
import { remote } from './remote';
import { startMain, startServices } from './shell';
import { App, TitleBar } from './ui/App';
import { MiniFocus, QuickAdd, Toast, TrayFlyout } from './ui/windows/Small';

const root = document.getElementById('app')!;
const kind = windowKind();
document.documentElement.dataset.window = kind;

// No browser context menu or reload keys inside the app.
if (isTauri) {
  window.addEventListener('contextmenu', (e) => {
    const t = e.target as HTMLElement;
    if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) e.preventDefault();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r') || (e.ctrlKey && e.key.toLowerCase() === 'p')) e.preventDefault();
  });
}

function Trouble({ error }: { error: unknown }) {
  return (
    <div class="app">
      <TitleBar />
      <div class="body" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div class="panel" style={{ flex: '0 1 460px', padding: 24, gap: 12 }}>
          <h1 class="serif" style={{ margin: 0, fontSize: 26 }}>Orbit ran into a problem</h1>
          <p class="muted" style={{ margin: 0, lineHeight: 1.5 }}>Your plan is safe on this PC. Reload to carry on.</p>
          <p class="error" style={{ margin: 0, userSelect: 'text' }}>{error instanceof Error ? error.message : String(error)}</p>
          <button class="btn primary big" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    </div>
  );
}

/** Whatever goes wrong on a screen, the window keeps its title bar, so it can always be moved and closed. */
class Safe extends Component<{ children: ComponentChildren }, { error?: unknown }> {
  state: { error?: unknown } = {};
  componentDidCatch(error: unknown) {
    console.error(error);
    this.setState({ error });
  }
  render() {
    return this.state.error !== undefined ? <Trouble error={this.state.error} /> : this.props.children;
  }
}

if (kind === 'main') {
  startMain()
    .then(() => {
      render(<Safe><App /></Safe>, root);
      return startServices();
    })
    .catch((error) => {
      console.error(error);
      if (!root.childElementCount) render(<Trouble error={error} />, root);
    });
} else {
  if (!isTauri) window.addEventListener('orbit-preview-close', () => window.close());
  void remote.start();
  const View = { mini: MiniFocus, quick: QuickAdd, tray: TrayFlyout, toast: Toast }[kind];
  const draw = () => render(<View key={location.hash} />, root);
  // Orbit reuses these windows; a new reminder arrives as a new address.
  window.addEventListener('hashchange', draw);
  draw();
}
