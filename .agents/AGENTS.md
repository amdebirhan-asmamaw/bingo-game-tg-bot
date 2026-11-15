
## API Integration and Mapping
- Never map backend payload structures into different frontend structures. Define exact types and schemas (e.g., Zod) that match the backend contracts and use those natively throughout the frontend.
- Do not create mapBackendToFrontend utility functions. The UI components must consume the data as provided by the API schema.

## UI Components & Filtering
- **SelectValue Fallback Bug**: When using `@base-ui/react/select` via the local `Select` component, the `<SelectValue />` component often fails to correctly render the text label for dynamic data or "ALL" fallbacks, resulting in raw values (e.g. `"ALL"`) being shown to the user. Do not use `<SelectValue />`. Instead, manually render the display label inside the `<SelectTrigger>` using a `<span>` (e.g., `<span data-slot="select-value">{options.find(o => o.value === value)?.label || "Any option"}</span>`).
- **Filter Dropdown Phrasing**: For empty/all states in filter dropdowns, never use "All [Noun]" (e.g., "All branches", "All statuses"). Instead, use "Any [noun]" (e.g., "Any branch", "Any status", "Any payer").
