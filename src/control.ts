// Tall Text: theme-aware multiline plain text field control.
// Task 4 per docs/plans/tall-text-v1.md.
import * as SDK from "azure-devops-extension-sdk";

const FORM_SERVICE_ID = "ms.vss-work-web.work-item-form";
const MIN_ROWS = 2;
const MAX_ROWS = 40;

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
let textarea: HTMLTextAreaElement;
let lastWritten: string | null = null;

function applyReadOnly(readOnly: boolean): void {
  if (textarea) {
    // readOnly, not disabled: a display-only long-text field must stay
    // focusable, selectable, and copyable.
    textarea.readOnly = forcedReadOnly || readOnly;
  }
}

async function detectReadOnly(): Promise<void> {
  if (typeof service.isReadOnly !== "function") {
    return;
  }
  try {
    applyReadOnly(await service.isReadOnly());
  } catch {
    // Optional capability; an editable default is the safe failure mode.
  }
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
      // Pre-init or torn-down channel; the next lifecycle event re-fits.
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

function flushWrite(): void {
  const value = textarea.value;
  if (value === lastWritten) {
    return;
  }
  if (lastWritten === null && value === "") {
    // The field never loaded and the box is empty: writing would clobber
    // a value we never displayed.
    return;
  }
  // Write-through on every input: setFieldValue is an in-page host call,
  // not a network round-trip. Debouncing here loses keystrokes when the
  // user saves within the debounce window.
  lastWritten = value;
  service.setFieldValue(fieldRef, value).then(
    (ok) => {
      if (!ok && lastWritten === value) {
        // The host refused the write (e.g., a rule made the field read
        // only). Reset tracking so blur retries, and show the truth.
        lastWritten = null;
        reloadQuietly();
      }
    },
    () => {
      if (lastWritten === value) {
        lastWritten = null;
      }
      reloadQuietly();
    },
  );
}

async function loadValue(): Promise<void> {
  if (!textarea) {
    return;
  }
  const raw = await service.getFieldValue(fieldRef);
  const value = typeof raw === "string" ? raw : raw == null ? "" : String(raw);
  lastWritten = value;
  if (document.activeElement !== textarea) {
    textarea.value = value;
    applyCollapseState();
  }
}

function acceptExternalValue(raw: unknown): void {
  if (!textarea) {
    return;
  }
  const incoming = typeof raw === "string" ? raw : raw == null ? "" : String(raw);
  if (incoming === lastWritten) {
    return;
  }
  lastWritten = incoming;
  if (document.activeElement !== textarea) {
    textarea.value = incoming;
    applyCollapseState();
  }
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
  textarea.addEventListener("input", flushWrite);
  textarea.addEventListener("focus", applyCollapseState);
  textarea.addEventListener("blur", () => {
    flushWrite();
    applyCollapseState();
  });
  // Users drag the corner to resize; follow the textarea with the iframe.
  new ResizeObserver(fitHostFrame).observe(textarea);
}

function reloadQuietly(): void {
  void loadValue().catch(() => {
    // The form was not ready; the next lifecycle event replays the read.
  });
}

const formEvents = {
  onLoaded: (args?: LoadedArgs): void => {
    if (args && typeof args.isReadOnly === "boolean") {
      applyReadOnly(args.isReadOnly);
    }
    reloadQuietly();
  },
  onRefreshed: reloadQuietly,
  onReset: reloadQuietly,
  onSaved: reloadQuietly,
  onUnloaded: (): void => {
    flushWrite();
  },
  onFieldChanged: (args: FieldChangedArgs): void => {
    const changed = args.changedFields ?? {};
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
    const parsedRows = Number(inputs.Rows);
    expandedRows = Number.isFinite(parsedRows) && parsedRows > 0
      ? Math.min(Math.max(Math.round(parsedRows), MIN_ROWS), MAX_ROWS)
      : 6;
    forcedReadOnly = inputs.ReadOnly === true || String(inputs.ReadOnly).toLowerCase() === "true";

    if (!fieldRef) {
      renderError("Tall Text: no field is configured. Edit this control on the form layout and pick a plain text field.");
      return;
    }

    // Register before any service round-trip: if an early read races the
    // form load, the onLoaded replay is the recovery path (verified 0.2.1).
    SDK.register(SDK.getContributionId(), formEvents);

    service = await SDK.getService<WorkItemFormService>(FORM_SERVICE_ID);
    const fields = await service.getFields();
    const match = fields.find((f) => f.referenceName.toLowerCase() === fieldRef.toLowerCase());
    if (!match) {
      renderError(`Tall Text: field '${fieldRef}' is not available on this work item type.`);
      return;
    }
    // Defense in depth only: the platform already rejects binding this
    // control to a non-plainText field at configuration time (verified:
    // the layout API returns InvalidContributionInputValue). The host
    // reports field types as undocumented numerics (plainText arrives as
    // 3 in this host), so reject only the unambiguous string form.
    if (String(match.type ?? "").toLowerCase() === "html") {
      renderError(`Tall Text: '${match.name}' is a rich text (HTML) field, not plain text.`);
      return;
    }

    buildUi(match.name, (inputs.HelpText ?? "").trim(), (inputs.Watermark ?? "").trim());
    applyReadOnly(false);
    await detectReadOnly();
    reloadQuietly();
    window.addEventListener("themeApplied", fitHostFrame);
    fitHostFrame();
  } catch (e) {
    renderError(`Tall Text could not initialize: ${String(e).slice(0, 200)}`);
  } finally {
    await SDK.notifyLoadSucceeded();
  }
}

void main();
