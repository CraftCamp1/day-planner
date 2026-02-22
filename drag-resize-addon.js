// This file contains the drag, resize, and filter logic to be added to index.html
// Insert after the renderTasks function

// Tag filtering
function setTagFilter(tag) {
  if (activeFilterTag === tag) {
    activeFilterTag = null;
  } else {
    activeFilterTag = tag;
  }
  renderTasks();
  updateTagFilterUI();
}

function clearTagFilter() {
  activeFilterTag = null;
  renderTasks();
  updateTagFilterUI();
}

function updateTagFilterUI() {
  document.querySelectorAll('.tag-item').forEach(item => {
    const tag = item.dataset.tag;
    if (tag === activeFilterTag) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });
}

// Setup tag filter clicks
document.getElementById('tag-list').addEventListener('click', (e) => {
  const tagItem = e.target.closest('.tag-item');
  if (tagItem) {
    const tag = tagItem.dataset.tag;
    if (tag) setTagFilter(tag);
  }
});

// Task dragging and resizing
// Note: This adds specific mousedown handlers for task blocks only
// Box selection on empty timeline areas is preserved via the existing global handler

function setupTaskDragResize() {
  // This will be called after renderTasks to attach handlers to task blocks
  document.querySelectorAll('.task-block').forEach(taskBlock => {
    taskBlock.addEventListener('mousedown', (e) => {
      const resizeHandle = e.target.closest('.resize-handle');
      
      if (resizeHandle) {
        // Start resizing
        e.preventDefault();
        e.stopPropagation();
        const taskId = resizeHandle.dataset.taskId;
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;
        
        isResizingTask = true;
        resizingTaskId = taskId;
        resizeHandle = resizeHandle.classList.contains('top') ? 'top' : 'bottom';
        resizeStartY = e.clientY;
        resizeOriginalStart = timeToMinutes(task.startTime);
        resizeOriginalEnd = timeToMinutes(task.endTime);
        
        taskBlock.classList.add('dragging');
        document.body.style.cursor = 'ns-resize';
        
      } else if (!e.target.closest('.resize-handle')) {
        // Start dragging task - only if not clicking on interactive elements
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
        
        const taskId = taskBlock.dataset.taskId;
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;
        
        // Don't interfere with shift/ctrl multi-select clicks
        if (e.shiftKey || e.ctrlKey) return;
        
        dragStartY = e.clientY;
        dragStartMins = timeToMinutes(task.startTime);
        dragDuration = timeToMinutes(task.endTime) - dragStartMins;
        
        // Store initial position to detect drag vs click
        const checkDrag = () => {
          const moved = Math.abs(e.clientY - dragStartY) > 5;
          if (moved && !isBoxSelecting) {
            isDraggingTask = true;
            draggingTaskId = taskId;
            taskBlock.classList.add('dragging');
            document.body.style.cursor = 'move';
          }
        };
        
        setTimeout(checkDrag, 100);
      }
    });
  });
}

// Call setupTaskDragResize after renderTasks by modifying renderTasks
// Add this line at the end of renderTasks function:
// setupTaskDragResize();

document.addEventListener('mousemove', (e) => {
  if (isResizingTask) {
    e.preventDefault();
    const deltaY = e.clientY - resizeStartY;
    const deltaMins = Math.round(deltaY);
    
    const task = tasks.find(t => t.id === resizingTaskId);
    if (!task) return;
    
    let newStart = resizeOriginalStart;
    let newEnd = resizeOriginalEnd;
    
    if (resizeHandle === 'top') {
      newStart = resizeOriginalStart + deltaMins;
      // Snap to 5-min intervals
      newStart = Math.round(newStart / 5) * 5;
      // Enforce min duration (10 min)
      if (newEnd - newStart < 10) newStart = newEnd - 10;
      if (newStart < 0) newStart = 0;
    } else {
      newEnd = resizeOriginalEnd + deltaMins;
      // Snap to 5-min intervals
      newEnd = Math.round(newEnd / 5) * 5;
      // Enforce min duration (10 min)
      if (newEnd - newStart < 10) newEnd = newStart + 10;
      if (newEnd > 1440) newEnd = 1440;
    }
    
    task.startTime = minutesToTime(newStart);
    task.endTime = minutesToTime(newEnd);
    renderTasks();
    
  } else if (isDraggingTask) {
    e.preventDefault();
    const deltaY = e.clientY - dragStartY;
    const deltaMins = Math.round(deltaY);
    
    let newStartMins = dragStartMins + deltaMins;
    // Snap to 5-min intervals
    newStartMins = Math.round(newStartMins / 5) * 5;
    
    // Keep within bounds
    if (newStartMins < 0) newStartMins = 0;
    if (newStartMins + dragDuration > 1440) newStartMins = 1440 - dragDuration;
    
    const task = tasks.find(t => t.id === draggingTaskId);
    if (task) {
      task.startTime = minutesToTime(newStartMins);
      task.endTime = minutesToTime(newStartMins + dragDuration);
      renderTasks();
    }
  }
});

document.addEventListener('mouseup', (e) => {
  if (isResizingTask || isDraggingTask) {
    document.body.style.cursor = '';
    document.querySelectorAll('.task-block').forEach(b => b.classList.remove('dragging'));
    
    // Save to history
    if (isResizingTask || isDraggingTask) {
      saveToHistory();
    }
    
    isResizingTask = false;
    isDraggingTask = false;
    resizingTaskId = null;
    draggingTaskId = null;
  }
});
