import { render } from 'preact';
import './styles.css';
import { isTauri, windowKind } from './bridge';
import { remote } from './remote';
import { startMain } from './shell';
import { App } from './ui/App';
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

if (kind === 'main') {
  void startMain().then(() => render(<App />, root));
} else {
  if (!isTauri) window.addEventListener('orbit-preview-close', () => window.close());
  void remote.start();
  const View = { mini: MiniFocus, quick: QuickAdd, tray: TrayFlyout, toast: Toast }[kind];
  const draw = () => render(<View key={location.hash} />, root);
  // Orbit reuses these windows; a new reminder arrives as a new address.
  window.addEventListener('hashchange', draw);
  draw();
}
