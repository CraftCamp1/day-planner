# Day Planner

A single-file, zero-dependency daily timeline planner that runs directly in any modern browser. All tasks and alert audio stay local in your browser (`localStorage` and `IndexedDB`).

## Features

- **Infinite multi-day timeline:** 1px-per-minute vertical schedule that automatically extends as you scroll across days, with a live current-time line and sticky day header.
- **Direct manipulation:** Double-click any slot to create a task, drag blocks across times or days with 5-minute snapping, resize durations from the bottom handle, and box-select or Shift/Ctrl-click multiple tasks for batch edits or deletion.
- **Overlap lanes & completion tracking:** Overlapping tasks lay out side by side automatically. Mark tasks done inline on the timeline or in the Today agenda rail.
- **Tags & filtering:** Organize tasks with `Work`, `Rest`, `Food`, or untagged (`None`) filters, plus priority levels and a month calendar view with task indicators.
- **Alerts & data portability:** Optional spoken reminders (Web Speech API) or custom audio files stored in `IndexedDB`, full Undo/Redo history (50 states), and JSON export/import.

## Usage

Open [index.html](./index.html) directly in a browser, or serve the repository root with any static file server:

```sh
python -m http.server 8000
```

### Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `N` | New task |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo |
| `Delete` | Delete selected tasks |
| `Escape` | Close modal or clear selection |

## Storage

- **Tasks:** Stored in `localStorage` under the `dayPlannerAllTasks` key.
- **Alert audio:** Stored in `IndexedDB` (`DayPlannerDB`, store `audio`, key `notificationAudio`).
