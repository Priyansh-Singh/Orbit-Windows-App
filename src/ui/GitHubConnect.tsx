// Connecting to the private GitHub repository that holds Orbit's data, the same way the iPhone app does.
import { useState } from 'preact/hooks';
import { openUrl } from '../bridge';
import { relativeAgo } from '../model/day';
import { describeError, engine } from '../sync/engine';
import { fullName, parseTarget, type GitHubTarget } from '../sync/github';
import type { Snapshot } from '../sync/runner';
import type { ConnectChoice } from '../sync/syncV2';
import { IconExternal } from './icons';
import { useAutoFocus } from './state';

const NEW_REPO = 'https://github.com/new';
const NEW_TOKEN = 'https://github.com/settings/personal-access-tokens/new';

type Step = { kind: 'form' } | { kind: 'checking' } | { kind: 'found'; snapshot: Snapshot; target: GitHubTarget } | { kind: 'empty'; target: GitHubTarget } | { kind: 'failed'; message: string };

export function GitHubConnect({ purpose, onDone, onCancel }: { /** `change` is for a new token, or another repository, while sync is already set up. */ purpose: 'setUp' | 'restore' | 'change'; onDone: () => void; onCancel?: () => void }) {
  const [repo, setRepo] = useState(purpose === 'change' ? engine.repoName : '');
  const [token, setToken] = useState('');
  const [step, setStep] = useState<Step>({ kind: 'form' });
  const [ticket, setTicket] = useState(0);
  const target = parseTarget(repo);
  const first = useAutoFocus<HTMLInputElement>();
  const canConnect = !!target && !!token.trim() && step.kind !== 'checking';

  const start = async (t: GitHubTarget, choice: ConnectChoice) => {
    setTicket(ticket + 1);
    onDone();
    await engine.connect(t, token.trim(), choice);
  };

  const check = async () => {
    if (!target) return;
    const mine = ticket + 1;
    setTicket(mine);
    setStep({ kind: 'checking' });
    try {
      const snapshot = await engine.inspect(target, token.trim());
      if (purpose === 'change' && fullName(target).toLowerCase() === engine.repoName.toLowerCase()) {
        // Same repository, new token: nothing to choose, just carry on.
        onDone();
        await engine.changeToken(token);
      } else if (snapshot) {
        if (purpose === 'restore') await start(target, 'useFolderCopy');
        else setStep({ kind: 'found', snapshot, target });
      } else if (purpose === 'restore') setStep({ kind: 'empty', target });
      else await start(target, 'keepThisDevice');
    } catch (e) {
      setStep({ kind: 'failed', message: describeError(e) });
    }
  };

  const busy = step.kind === 'checking';
  const showForm = step.kind === 'form' || step.kind === 'checking' || step.kind === 'failed';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {showForm && (
        <>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span class="row" style={{ justifyContent: 'space-between' }}>
              <span class="label" style={{ margin: 0 }}>Repository</span>
              <button type="button" class="btn link" style={{ height: 18, fontSize: 11.5 }} onClick={() => void openUrl(NEW_REPO)}>New repository <IconExternal size={11} /></button>
            </span>
            <input class="field" placeholder="you/orbit-data" value={repo} ref={purpose === 'change' ? undefined : first} disabled={busy} spellcheck={false} autocomplete="off" onInput={(e) => setRepo((e.target as HTMLInputElement).value)} />
            {repo.trim() && !target ? <span class="error">Write it as owner/name, like you/orbit-data.</span> : <span class="hintline">{purpose === 'restore' ? 'The same one your iPhone uses.' : 'A private repository with a README. Use the same one on every device.'}</span>}
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span class="row" style={{ justifyContent: 'space-between' }}>
              <span class="label" style={{ margin: 0 }}>Access token</span>
              <button type="button" class="btn link" style={{ height: 18, fontSize: 11.5 }} onClick={() => void openUrl(NEW_TOKEN)}>New token <IconExternal size={11} /></button>
            </span>
            <input class="field" type="password" placeholder="github_pat_…" value={token} ref={purpose === 'change' ? first : undefined} disabled={busy} spellcheck={false} autocomplete="off"
              onInput={(e) => setToken((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && canConnect && void check()} />
            <span class="hintline">Under Repository access choose Only select repositories and pick that one. Under Permissions add Contents: Read and write. The token stays in Windows Credential Manager.</span>
          </label>
          {step.kind === 'failed' && <div class="error" role="alert">{step.message}</div>}
          <div class="row">
            <button class="btn primary big" style={{ flex: 1 }} disabled={!canConnect} onClick={() => void check()}>
              {busy ? `Checking ${target ? fullName(target) : ''}…` : step.kind === 'failed' ? 'Try again' : 'Connect'}
            </button>
            {onCancel && <button class="btn big" onClick={onCancel}>Cancel</button>}
          </div>
        </>
      )}
      {step.kind === 'found' && (
        <>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>{fullName(step.target)} already has Orbit data</div>
          <div class="muted" style={{ fontSize: 12.5 }}>
            Saved from {step.snapshot.deviceName} {relativeAgo(step.snapshot.updatedAt)} with {step.snapshot.data.tasks.length} task{step.snapshot.data.tasks.length === 1 ? '' : 's'}.
          </div>
          <button class="btn primary big" onClick={() => void start(step.target, 'useFolderCopy')}>Use GitHub's copy</button>
          <button class="btn big" onClick={() => void start(step.target, 'mergeBoth')}>Merge both</button>
          <button class="btn danger big" onClick={() => void start(step.target, 'keepThisDevice')}>Keep only this PC's data</button>
          <button class="btn link" onClick={() => setStep({ kind: 'form' })}>Cancel</button>
        </>
      )}
      {step.kind === 'empty' && (
        <>
          <div class="muted" style={{ fontSize: 12.5 }}>There's no Orbit data in {fullName(step.target)} yet. Turn on GitHub sync on your iPhone first, then come back here.</div>
          <button class="btn big" onClick={() => void start(step.target, 'keepThisDevice')}>Start syncing this PC anyway</button>
          <button class="btn link" onClick={() => setStep({ kind: 'form' })}>Cancel</button>
        </>
      )}
    </div>
  );
}
