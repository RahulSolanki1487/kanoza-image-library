# 0001 - Lit web component core with thin framework wrappers

Status: Accepted - 2026-12-09

## Context
The control must work in Angular, React and Vue, be lightweight, use Bootstrap 5.3 and be fully rebrandable. The sibling `kanoza-video-player` already solved this shape.

## Decision
One framework-agnostic core built with Lit in light DOM (so the host's Bootstrap CSS applies), plus thin Angular, React and Vue wrappers that only forward props and events. Wrappers contain no logic.

## Alternatives considered
- **Three native implementations (as in `kanoza-file-explorer`):** triples the work and the bugs.
- **Shadow DOM:** Bootstrap's global CSS cannot reach inside it, which defeats Bootstrap theming.

## Consequences
One codebase and one behaviour. Light DOM means styles are shared with the page, so class names are prefixed `kz-` and kept stable as public API.
