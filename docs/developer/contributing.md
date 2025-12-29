## Contributing

### Goals (what we optimize for)

- **Maintainability**: small modules, clear separation of concerns
- **No bundler**: keep browser code readable/debuggable
- **Single source of truth for slide types**: schema/defaults/rendering live in `shared/`
- **Safety**: escape user content; keep shared renderers pure
- **Cleanup**: any client runtime side-effects must be cleaned up

### Where changes should go

- **New slide types**: `shared/slide-types/types/<type>.js` + registry entry
- **Client behavior**: `client/lib/*` or `client/views/**` (must support cleanup)
- **Server endpoints**: `server/routes/**`
- **Persistence**: `server/storage/**`
- **Exports/HTML rendering**: `server/utils/**` using shared slide rendering

### Safety rules (HTML)

User-provided text must be:

- escaped with `esc()` from `shared/slide-types/helpers.js`, or
- rendered via `markdownToSafeHtml()` from `shared/markdown.js`

Do not introduce raw/unsafe HTML insertion.








