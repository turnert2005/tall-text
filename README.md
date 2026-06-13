# Tall Text

Theme-aware multiline plain text fields for Azure DevOps work items.
No more one-line truncation.

## Why

Azure DevOps renders multiline plainText custom fields as a single truncated line on the work item form.
Tall Text renders the full text in a properly sized box that matches your theme, dark or light.

## Status

1.0.0 publish candidate, pending publisher sign-off on the public listing.
See `docs/plans/tall-text-v1.md` for the build plan and roadmap.

## Control inputs

| Input | Type | Default | Purpose |
|---|---|---|---|
| Field | plainText work item field | required | The field this control displays and edits. |
| Rows | number | 6 | Visible rows when expanded (2 to 40). |
| HelpText | string | empty | Optional hint rendered under the box. |
| Watermark | string | empty | Placeholder shown when the field is empty. |
| ReadOnly | boolean | false | Render the field display-only regardless of work item state. |

ReadOnly text stays selectable and copyable.

## Local build

```bash
npm install
npm run build      # bundle to dist/control.js
npm run typecheck  # tsc, no emit
npm run package    # build + create .vsix via tfx
```

## Provenance

Tall Text is an independent clean-room implementation.
It shares no code with any prior marketplace extension.

## License

MIT.
No telemetry, no external calls; the control talks only to the Azure DevOps host frame.
