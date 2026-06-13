// Tall Text: theme-aware multiline plain text field control.
import * as SDK from "azure-devops-extension-sdk";

const FORM_SERVICE_ID = "ms.vss-work-web.work-item-form";
const MIN_ROWS = 2;
const MAX_ROWS = 40;
const SPELLCHECK_MAX_CHARS = 50000;
const NOTICE_MS = 5000;

// Minimal local typings for the one host service we use; pulling the full
// azure-devops-extension-api package would bundle far more than needed.
interface WorkItemFieldInfo {
  referenceName: string;
  name: string;
  type?: unknown;
}

interface WorkItemFormService {
  getFieldValue(field: string): Promise<unknown>;
  setFieldValue(field: string, value: unknown): Promise<boolean>;
  getFields(): Promise<WorkItemFieldInfo[]>;
  // Not every host build exposes this on the proxy; feature-detect before use.
  isReadOnly?(): Promise<boolean>;
}

interface LoadedArgs {
  isReadOnly?: boolean;
}

interface WitInputs {
  Field?: string;
  Rows?: string | number;
  HelpText?: string;
  Watermark?: string;
  ReadOnly?: string | boolean;
}

interface FieldChangedArgs {
  changedFields?: Record<string, unknown>;
}

let service: WorkItemFormService;
let fieldRef = "";
let expandedRows = 6;
let forcedReadOnly = false;
let hostReadOnly = false;
let textarea: HTMLTextAreaElement;
let lastWritten: string | null = null;
let loaded = false;
let userDirty = false;
let writeInFlight = false;
let writeQueued = false;

// The textarea API normalizes CRLF to LF; normalize at the boundary so
// tracking always matches what the textarea reads back.
function normalize(raw: unknown): string {
  const s = typeof raw === "string" ? raw : raw == null ? "" : String(raw);
  return s.replace(/\r\n?/g, "\n");
}

function root(): HTMLElement {
  const el = document.getElementById("root");
  if (!el) {
    throw new Error("missing #root");
  }
  return el;
}

function fitHostFrame(): void {
  requestAnimationFrame(() => {
    try {
      SDK.resize(undefined, document.body.scrollHeight);
    } catch {
      // Pre-handshake resize has nowhere to go; the post-init fit covers it.
    }
  });
}

function renderError(message: string): void {
  root().innerHTML = "";
  const div = document.createElement("div");
  div.className = "tt-error";
  div.setAttribute("role", "alert");
  div.textContent = message;
  root().appendChild(div);
  fitHostFrame();
}

function showNotice(text: string): void {
  if (!textarea) {
    return;
  }
  let n = document.getElementById("tt-notice");
  if (!n) {
    n = document.createElement("div");
    n.id = "tt-notice";
    n.className = "tt-notice";
    n.setAttribute("role", "status");
    textarea.insertAdjacentElement("afterend", n);
  }
  n.textContent = text;
  fitHostFrame();
  window.setTimeout(() => {
    if (n && n.textContent === text) {
      n.textContent = "";
      fitHostFrame();
    }
  }, NOTICE_MS);
}

function applyReadOnly(): void {
  if (textarea) {
    // readOnly, not disabled: a display-only long-text field must stay
    // focusable, selectable, and copyable.
    textarea.readOnly = forcedReadOnly || hostReadOnly;
  }
}

function setHostReadOnly(value: boolean): void {
  hostReadOnly = value;
  applyReadOnly();
}

async function detectReadOnly(): Promise<void> {
  if (typeof service.isReadOnly !== "function") {
    return;
  }
  try {
    setHostReadOnly(await service.isReadOnly());
  } catch {
    // Optional capability; an editable default is the safe failure mode.
  }
}

function applyCollapseState(): void {
  const focused = document.activeElement === textarea;
  const empty = textarea.value.length === 0;
  const collapse = empty && !focused;
  textarea.rows = collapse ? 1 : expandedRows;
  if (collapse) {
    textarea.style.height = "";
  }
  fitHostFrame();
}

function applySpellcheckBudget(): void {
  textarea.spellcheck = textarea.value.length < SPELLCHECK_MAX_CHARS;
}

function settleWrite(value: string, failed: boolean): void {
  writeInFlight = false;
  if (failed && lastWritten === value) {
    lastWritten = null;
    showNotice("The work item refused this edit; showing the saved value.");
    reloadQuietly();
  }
  if (writeQueued) {
    writeQueued = false;
    flushWrite();
  } else if (!failed && textarea && textarea.value === lastWritten) {
    userDirty = false;
  }
}

function flushWrite(): void {
  if (!textarea || !loaded) {
    return;
  }
  if (writeInFlight) {
    // Coalesce: one payload per round trip, latest value wins on settle.
    writeQueued = true;
    return;
  }
  const value = textarea.value;
  if (value === lastWritten) {
    userDirty = false;
    return;
  }
  writeInFlight = true;
  lastWritten = value;
  service.setFieldValue(fieldRef, value).then(
    (ok) => settleWrite(value, !ok),
    () => settleWrite(value, true),
  );
}

async function loadValue(): Promise<void> {
  if (!textarea) {
    return;
  }
  const value = normalize(await service.getFieldValue(fieldRef));
  const firstLoad = !loaded;
  loaded = true;
  lastWritten = value;
  if (!userDirty) {
    // No edit in progress: the host value is authoritative, focused or not.
    textarea.value = value;
    applySpellcheckBudget();
    applyCollapseState();
  } else if (firstLoad) {
    // The user typed before the first load completed; their visible buffer
    // wins deliberately rather than being clobbered or silently dropped.
    flushWrite();
  }
}

function acceptExternalValue(raw: unknown): void {
  if (!textarea) {
    return;
  }
  const incoming = normalize(raw);
  if (incoming === lastWritten) {
    return;
  }
  lastWritten = incoming;
  if (!userDirty) {
    textarea.value = incoming;
    applySpellcheckBudget();
    applyCollapseState();
  }
}

function reloadQuietly(): void {
  void loadValue().catch(() => {
    // The form was not ready; the next lifecycle event replays the read.
  });
}

function buildUi(fieldName: string, helpText: string, watermark: string): void {
  root().innerHTML = "";
  textarea = document.createElement("textarea");
  textarea.className = "tt-textarea";
  textarea.rows = expandedRows;
  textarea.placeholder = watermark;
  textarea.setAttribute("aria-label", fieldName);
  if (helpText) {
    const hint = document.createElement("div");
    hint.className = "tt-hint";
    hint.id = "tt-hint";
    hint.textContent = helpText;
    textarea.setAttribute("aria-describedby", "tt-hint");
    root().append(textarea, hint);
  } else {
    root().appendChild(textarea);
  }
  textarea.addEventListener("input", () => {
    userDirty = true;
    flushWrite();
  });
  textarea.addEventListener("focus", applyCollapseState);
  textarea.addEventListener("blur", () => {
    flushWrite();
    applyCollapseState();
  });
  new ResizeObserver(() => fitHostFrame()).observe(textarea);
  applyReadOnly();
}

const formEvents = {
  onLoaded: (args?: LoadedArgs): void => {
    if (args && typeof args.isReadOnly === "boolean") {
      setHostReadOnly(args.isReadOnly);
    }
    reloadQuietly();
  },
  onRefreshed: reloadQuietly,
  onReset: reloadQuietly,
  onSaved: reloadQuietly,
  onUnloaded: (): void => {
    // Deliberately no flush: the form may already be rebinding to the next
    // work item (next/prev navigation recycles this iframe), and a write
    // here could land on the wrong item. Write-through plus the blur flush
    // means nothing legitimate is pending at unload.
  },
  onFieldChanged: (args?: FieldChangedArgs): void => {
    const changed = args?.changedFields ?? {};
    const key = Object.keys(changed).find((k) => k.toLowerCase() === fieldRef.toLowerCase());
    if (key !== undefined) {
      acceptExternalValue(changed[key]);
    }
  },
};

async function main(): Promise<void> {
  try {
    await SDK.init({ loaded: false, applyTheme: true });
    const inputs = (SDK.getConfiguration().witInputs ?? {}) as WitInputs;
    fieldRef = (inputs.Field ?? "").trim();
    forcedReadOnly = inputs.ReadOnly === true || String(inputs.ReadOnly ?? "").toLowerCase() === "true";
    const parsedRows = Number(inputs.Rows);
    expandedRows = Number.isFinite(parsedRows) && parsedRows > 0
      ? Math.min(Math.max(Math.round(parsedRows), MIN_ROWS), MAX_ROWS)
      : 6;

    if (!fieldRef) {
      renderError("Tall Text: no field is configured. Edit this control on the form layout and pick a plain text field.");
      return;
    }

    // Register before the service round trips: if an early read races the
    // form load, the onLoaded replay is the recovery path (verified 0.2.1).
    SDK.register(SDK.getContributionId(), formEvents);
    service = await SDK.getService<WorkItemFormService>(FORM_SERVICE_ID);
    const fields = await service.getFields();
    const match = fields.find((f) => f.referenceName.toLowerCase() === fieldRef.toLowerCase());
    if (!match) {
      renderError(`Tall Text: field '${fieldRef}' is not available on this work item type.`);
      return;
    }
    // Depth guard only; the platform rejects wrong-type bindings at config
    // time. This host reports plainText as numeric 3 and html as numeric 4;
    // reject only unambiguous html representations to avoid false positives.
    if (match.type === 4 || String(match.type ?? "").toLowerCase() === "html") {
      renderError(`Tall Text: '${match.name}' is not a plain text (multiline) field.`);
      return;
    }

    buildUi(match.name, (inputs.HelpText ?? "").trim(), (inputs.Watermark ?? "").trim());
    await detectReadOnly();
    reloadQuietly();
    window.addEventListener("themeApplied", fitHostFrame);
    fitHostFrame();
  } finally {
    await SDK.notifyLoadSucceeded();
  }
}

void main();
