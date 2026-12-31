// Every request form on the site. It checks answers as they are typed, keeps the chosen files,
// proves to the receiver that a real browser is sending, and delivers the request.
// The receiver (worker/jsm-request.js in the DakotaValleyHaul-Rebuild repository) repeats every
// check, because a bot can skip this page. Here they only save the visitor a round trip.

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Pass = { query: string; issued: number; wait: number };
type Reply = { success: boolean; missing?: string[]; errors?: Record<string, string>; error?: string; retry?: 'early' | 'ticket' | 'busy'; wait?: number };

const MB = 1024 * 1024;
const FILE_TYPES = /\.(pdf|docx?|xlsx?|csv|txt|jpe?g|png|webp|heic)$/i;
const PERSONAL_EMAIL = /@((gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|icloud|proton(mail)?)\.[a-z]{2,3}(\.[a-z]{2})?|(live|msn|aol|me|mac)\.com|(comcast|centurylink|charter|att|sbcglobal|verizon|cox)\.net)$/i;
const PASS_LIFE = 11 * 60 * 60 * 1000; // the receiver accepts them for 12 hours

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/* ---------- Answers ---------- */

function phoneNumber(value: string): string {
  const [, main = '', extension] = value.trim().match(/^(.*?)(?:\s*(?:ext\.?|extension|x|#)\s*(\d{1,6}))?$/i) || [];
  const digits = main.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}${extension ? ` ext. ${extension}` : ''}` : '';
}

function squareFeet(value: string): string {
  const typed = value.replace(/[,\s]|sq.*$/gi, '');
  const feet = /^[\d.]+k$/i.test(typed) ? parseFloat(typed) * 1000 : Number(typed);
  return feet >= 100 && feet <= 10_000_000 ? Math.round(feet).toLocaleString('en-US') : '';
}

// What is wrong with an answer, or '' when it is fine.
function wrongWith(field: Field): string {
  const value = field.value.trim();
  const message = field.dataset.error || 'Please check this answer.';
  if (!value) return field.required ? message : '';
  if (field.name === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value)) return message;
    if (PERSONAL_EMAIL.test(value)) return 'Use your company email, not a personal one. No company email? Please call us.';
  }
  if (field.name === 'phone' && !phoneNumber(value)) return message;
  if (field.name === 'square_footage' && !squareFeet(value)) return message;
  if (field instanceof HTMLInputElement && field.type === 'date' && field.min && value < field.min) return 'Choose today or a later date.';
  return '';
}

// The line under a question shows its help, or the problem while there is one.
function mark(control: HTMLElement, message: string): void {
  const note = document.getElementById((control.getAttribute('aria-describedby') || '').split(' ').pop()!);
  if (!note) return;
  note.dataset.help ??= note.textContent || '';
  const text = message || note.dataset.help;
  if (note.textContent !== text) note.textContent = text;
  note.classList.toggle('wrong', Boolean(message));
  if (message) control.setAttribute('aria-invalid', 'true');
  else control.removeAttribute('aria-invalid');
}

/* ---------- Proof that a real browser is sending ---------- */

// The receiver hands out a ticket with a small puzzle. The visitor's browser solves it while they
// type. The short pauses keep typing smooth on a slow phone.
async function solve(ticket: string, bits: number): Promise<number> {
  const encoder = new TextEncoder();
  for (let from = 0; ; from += 128) {
    const tries = await Promise.all(Array.from({ length: 128 }, (_, i) => crypto.subtle.digest('SHA-256', encoder.encode(`${ticket}:${from + i}`))));
    const answer = tries.findIndex((digest) => new DataView(digest).getUint32(0) >>> (32 - bits) === 0);
    if (answer >= 0) return from + answer;
    await pause(0);
  }
}

async function getPass(endpoint: string): Promise<Pass> {
  const response = await fetch(`${endpoint}/start`, { cache: 'no-store' });
  const { ticket, bits, wait } = await response.json();
  const issued = Date.now(); // a little later than the receiver's own clock, never earlier
  if (!ticket) throw new Error('No ticket');
  return { query: `ticket=${ticket}&answer=${await solve(ticket, bits)}`, issued, wait };
}

/* ---------- Sending ---------- */

function post(address: string, body: FormData, progress: (share: number) => void): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest(); // fetch cannot report upload progress
    request.open('POST', address);
    request.responseType = 'json';
    request.timeout = 5 * 60 * 1000;
    request.upload.onprogress = (event) => { if (event.lengthComputable) progress(event.loaded / event.total); };
    request.onload = () => (request.response ? resolve(request.response) : reject(new Error('No reply')));
    request.onerror = request.ontimeout = () => reject(new Error('No connection'));
    request.send(body);
  });
}

function startForm(form: HTMLFormElement): void {
  const find = <T extends HTMLElement>(selector: string) => form.querySelector<T>(selector)!;
  const button = find<HTMLButtonElement>('button[type="submit"]');
  const problem = find('[data-problem]');
  const picker = find<HTMLInputElement>('input[type="file"]');
  const drop = find('[data-upload]');
  const list = find('[data-file-list]');
  const choices = find('[data-choices]');
  const wait = find('[data-wait]');
  const fields = [...form.querySelectorAll<Field>('.field > input, .field > select, .field > textarea')];
  const label = button.textContent!;
  const answer = (name: string) => fields.find((field) => field.name === name)?.value.trim() || '';
  const wanted = () => [...choices.querySelectorAll<HTMLInputElement>(':checked')].map((choice) => choice.value).join(', ');
  let files: File[] = [];
  let pass: Promise<Pass> | null = null;
  let sending = false;

  form.noValidate = true;
  const today = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10); // Minnesota's date
  form.querySelectorAll<HTMLInputElement>('input[type="date"]').forEach((input) => { input.min = today; });

  /* Checks */
  const choiceProblem = () => (choices.querySelector(':checked') ? '' : choices.dataset.error!);
  const check = (field: Field) => { const message = wrongWith(field); mark(field, message); return !message; };
  for (const field of fields) {
    field.addEventListener('change', () => {
      if (field.name === 'phone') field.value = phoneNumber(field.value) || field.value;
      if (field.name === 'square_footage') field.value = squareFeet(field.value) || field.value;
      if (field.value.trim()) check(field);
    });
    // While a problem shows, clear it as soon as the answer is right.
    field.addEventListener('input', () => { if (field.hasAttribute('aria-invalid') && !wrongWith(field)) mark(field, ''); });
  }
  choices.addEventListener('change', () => { if (!choiceProblem()) mark(choices, ''); });

  /* Files */
  function addFiles(added: Iterable<File>): void {
    let message = '';
    for (const file of added) {
      const total = files.reduce((sum, kept) => sum + kept.size, file.size);
      if (files.some((kept) => kept.name === file.name && kept.size === file.size)) continue;
      if (!FILE_TYPES.test(file.name)) message = `${file.name} is not a type we can open. Send PDF, Word, Excel or photos.`;
      else if (!file.size) message = `${file.name} is empty.`;
      else if (file.size > 20 * MB) message = `${file.name} is over 20 MB. Paste a link to it below instead.`;
      else if (files.length === 5) message = 'You can send up to 5 files.';
      else if (total > 25 * MB) message = 'Those files are over 25 MB together. Send fewer, or paste a link below.';
      else files.push(file);
    }
    mark(picker, message);
    showFiles();
  }
  function showFiles(): void {
    list.hidden = !files.length;
    list.replaceChildren(...files.map((file) => {
      const row = document.createElement('li');
      const name = document.createElement('span');
      const size = document.createElement('small');
      const remove = document.createElement('button');
      name.textContent = file.name;
      size.textContent = file.size < MB ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / MB).toFixed(1)} MB`;
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${file.name}`);
      remove.addEventListener('click', () => { files = files.filter((kept) => kept !== file); mark(picker, ''); showFiles(); picker.focus(); });
      row.append(name, size, remove);
      return row;
    }));
  }
  picker.addEventListener('change', () => { addFiles(picker.files || []); picker.value = ''; });
  for (const type of ['dragenter', 'dragover', 'dragleave', 'drop'] as const) {
    drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.toggle('over', type === 'dragenter' || type === 'dragover');
      if (type === 'drop') addFiles(event.dataTransfer?.files || []);
    });
  }

  /* Ticket: asked for at the first touch, so it is ready long before the visitor is. */
  async function ready(): Promise<Pass> {
    const mine = pass ??= getPass(form.action);
    try {
      const current = await mine;
      if (Date.now() - current.issued < PASS_LIFE) return current;
    } catch (error) {
      if (pass === mine) pass = null;
      throw error;
    }
    if (pass === mine) pass = null;
    return ready();
  }
  const prepare = () => { ready().catch(() => { /* tried again when sending */ }); };
  form.addEventListener('focusin', prepare, { once: true });
  form.addEventListener('pointerdown', prepare, { once: true });

  /* Sending */
  function setBusy(text: string): void {
    sending = Boolean(text);
    button.setAttribute('aria-disabled', String(sending));
    button.textContent = text || label;
    wait.textContent = sending ? 'Sending your request to JSM. Please keep this page open.' : '';
  }

  // The request as an email, for a network that blocks the form.
  function emailLink(): string {
    const rows = fields.filter((field) => field.value.trim()).map((field) => `${form.querySelector(`label[for="${field.id}"]`)!.textContent!.replace(/[ *?]+$/, '')}: ${field.value.trim()}`);
    const company = answer('company');
    let body = [`Needs: ${wanted()}`, ...rows, ...(files.length ? ['', `Please attach: ${files.map((file) => file.name).join(', ')}`] : [])].join('\n')
      .replace(/[\ud800-\udfff]/g, ''); // half an emoji would break the link
    while (encodeURIComponent(body).length > 1700) body = body.slice(0, -20); // Outlook on Windows ignores longer ones
    return `?subject=${encodeURIComponent(`Service request${company ? ` from ${company}` : ''}`)}&body=${encodeURIComponent(body)}`;
  }

  function fail(message: string): void {
    const email = find<HTMLAnchorElement>('[data-problem-email]');
    email.href = email.href.split('?')[0] + emailLink();
    find('[data-problem-text]').textContent = message;
    problem.hidden = false;
    problem.focus();
  }

  async function deliver(tries = 3): Promise<Reply> {
    const { query, issued, wait } = await ready();
    await pause(issued + wait + 100 - Date.now());
    const body = new FormData(form);
    body.delete('files');
    files.forEach((file) => body.append('files', file, file.name));
    body.set('page', location.pathname);
    let reply: Reply;
    try {
      reply = await post(`${form.action}/request?${query}`, body, (share) => {
        if (files.length) button.textContent = share < 1 ? `Sending ${Math.round(share * 100)}%` : 'Almost done…';
      });
    } catch (error) {
      // A dropped connection. The same ticket is safe to send twice: it is only delivered once.
      if (tries) return deliver(tries - 1);
      pass = null;
      throw error;
    }
    if (!reply.retry || !tries) return reply;
    if (reply.retry === 'ticket') pass = null;
    await pause(reply.wait || 0); // sent too soon, or the first try is still being delivered
    return deliver(tries - 1);
  }

  // What was sent, for the confirmation page. It stays in this browser tab and is gone when the tab closes.
  function keepReceipt(): void {
    const size = answer('square_footage');
    try {
      sessionStorage.setItem('jsm-receipt', JSON.stringify({
        sent: new Date().toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
        company: answer('company'),
        needs: `${wanted()}\n${[size && `${size} sq ft`, answer('frequency')].filter(Boolean).join(', ')}`,
        files: files.map((file) => file.name).join('\n'),
        contact: `${answer('email')}\n${answer('phone')}`,
      }));
    } catch { /* storage is off; the confirmation page works without it */ }
  }

  function finish(missing: string[]): void {
    pass = null;
    if (!missing.length) { keepReceipt(); location.assign('/thank-you/'); return; }
    const done = document.createElement('div');
    done.className = 'form-problem';
    done.setAttribute('role', 'alert');
    done.tabIndex = -1;
    const email = find<HTMLAnchorElement>('[data-problem-email]').href.split('?')[0];
    done.innerHTML = '<p>Your request has been sent, but not every file came through.</p><p>Please email <span></span> to <a></a>.</p>';
    done.querySelector('span')!.textContent = missing.join(', ');
    Object.assign(done.querySelector('a')!, { href: email, textContent: email.replace('mailto:', '') });
    form.replaceChildren(done);
    done.focus();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;
    problem.hidden = true;
    fields.forEach(check);
    mark(choices, choiceProblem());
    const first = form.querySelector<HTMLElement>('[aria-invalid="true"]:not([type="file"])');
    if (first) { (first === choices ? choices.querySelector('input')! : first).focus(); return; }

    setBusy('Sending…');
    try {
      const reply = await deliver();
      if (reply.success) { finish(reply.missing || []); return; }
      setBusy('');
      const targets = Object.entries(reply.errors || {}).map(([name, message]) => {
        const control = name === 'files' ? picker : name === 'services_needed' ? choices : fields.find((field) => field.name === name);
        if (control) mark(control, message);
        return control;
      });
      if (targets[0]) { (targets[0] === choices ? choices.querySelector('input')! : targets[0]).focus(); return; }
      fail(reply.error || Object.values(reply.errors || {})[0] || 'Your request did not go through.');
    } catch {
      setBusy('');
      fail('Your request did not go through. Check your connection and send it again.');
    }
  });

  // Coming back with the Back button after sending shows a fresh form, not a spent one.
  addEventListener('pageshow', (event) => { if (event.persisted && sending) location.reload(); });
}

export function startRequestForms(): void {
  document.querySelectorAll<HTMLFormElement>('form[data-request-form]').forEach((form) => {
    if (form.dataset.ready) return;
    form.dataset.ready = 'true';
    startForm(form);
  });
}
