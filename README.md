# Day Planner

A single-file, zero-dependency daily timeline planner that runs directly in any modern browser. All tasks and alert audio stay local in your browser (`localStorage` and `IndexedDB`).

## Features

- **Infinite multi-day timeline:** 1px-per-minute vertical schedule that automatically extends as you scroll across days, with a live current-time line and sticky day header.
- **Direct manipulation:** Click or tap an empty slot to create a task, drag blocks across times or days with 5-minute snapping, resize from either edge, and box-select or Shift/Ctrl-click multiple tasks for batch edits or deletion.
- **Overlap lanes & completion tracking:** Overlapping tasks appear side by side with an overlap icon. The editor flags competing times before you save, including tasks hidden by filters. Mark tasks done inline on the timeline or in the Today agenda rail.
- **Tags & filtering:** Organize tasks with `Work`, `Rest`, `Food`, or untagged (`None`) filters, plus a month calendar view with task indicators.
- **Alerts & data portability:** Optional spoken reminders (Web Speech API) or custom audio files stored in `IndexedDB`, full Undo/Redo history (50 states), and JSON export/import.

## Usage

Open [index.html](./index.html) directly in a browser, or serve the repository root with any static file server:

```sh
python -m http.server 8000
```

On touchscreens, swipe over a task to scroll or drag its dotted grip to move it. Drag the top or bottom edge to adjust one endpoint. The preview shows the date and time before you release. In the editor, change the date to move a task directly to another day. Times use the local 24-hour clock. End at `24:00` for midnight, and split overnight work into two tasks.

### Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `N` | New task |
| `↑` / `↓` on the schedule | Choose a time in five-minute steps. Hold Shift for one hour |
| `←` / `→` on the schedule | Previous or next day |
| `Enter` on the schedule | Add at the selected time |
| Arrow keys in the calendar | Move by day or week |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo |
| `Ctrl+Y` | Redo |
| `↑` / `↓` | Move a focused task by five minutes |
| `Shift+↑` / `Shift+↓` | Adjust the end time |
| Hold `Alt` | Use one-minute precision with arrows or dragging |
| `Enter` | Edit a focused task or save from a text field |
| `Ctrl+Enter` | Save from anywhere in the task editor |
| `Delete` | Delete selected tasks or the focused task |
| `Escape` | Cancel a drag, close the active dialog or drawer, or clear selection |

Use Command in place of Ctrl on macOS. Delete, reset and import also offer an Undo button in the notification. History lasts until the tab reloads.

## Storage

- **Tasks:** Stored in `localStorage` under the `dayPlannerAllTasks` key.
- **Alert audio:** Stored in `IndexedDB` (`DayPlannerDB`, store `audio`, key `notificationAudio`).

If saved tasks are damaged, the planner loads readable entries and backs up the original text under a timestamped dayPlannerAllTasks.recovery key before saving. If storage fails, export JSON before closing the tab. Import validates the entire file before replacing tasks.

## Browser checks

With Node.js, Playwright and its Chromium browser installed, run the following from the repository root. The optional argument is an existing directory for the screenshots.

~~~sh
node planner.e2e.cjs .
~~~

The script opens the local file in isolated desktop and touch contexts. It checks task editing, history, persistence, date boundaries, quick-add, overlaps, JSON downloads and restores, storage recovery and horizontal overflow. Screenshots use a fixed clock and sample schedule.
