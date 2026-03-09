(function() {
  if (!window.electronAPI) {
    console.error('electronAPI is not available.');
    const container = document.getElementById('notesContainer');
    if (container) {
      container.innerHTML = '<div class="note-card" style="background: white; border: 2px solid red; display: flex; align-items: center; justify-content: center; color: red; font-size: 16px; text-align: center;">❌ 错误：无法连接到主进程。</div>';
    }
    return;
  }

  const { electronAPI } = window;

  const noteCard = document.getElementById('noteCard');
  const noteContent = document.getElementById('noteContent');
  const addBtn = document.getElementById('addBtn');
  const histBtn = document.getElementById('histBtn');
  const setBtn = document.getElementById('setBtn');
  const minimizeBtn = document.getElementById('minimizeBtn');
  const resizeHandle = noteCard.querySelector('.resize-handle');
  
  const historyModal = document.getElementById('historyModal');
  const closeModal = document.getElementById('closeModal');
  const deletedList = document.getElementById('deletedList');
  const settingsModal = document.getElementById('settingsModal');
  const closeSettings = document.getElementById('closeSettings');
  const opacitySlider = document.getElementById('opacitySlider');
  const opacityValue = document.getElementById('opacityValue');
  const colorPicker = document.getElementById('colorPicker');
  const bgColorPicker = document.getElementById('bgColorPicker');
  const autoLaunchSetting = document.getElementById('autoLaunchSetting');

  // 状态：notes 数组永远只包含一个便签
  let notes = [];
  let deletedNotes = [];
  let settings = {
    opacity: 0.3,
    bgColor: '#ffffff',
    textColor: '#1e2b3c',
    autoLaunch: false
  };

  const DEFAULT_NOTE = { id: 'default-1', content: '✨ 欢迎使用透明便签\n\n点击➕清空并新建\n点击📋查看历史\n点击⚙️设置\n点击➖最小化\n点击🗑️清空内容' };

  // 拖动调整大小相关变量
  let resizing = false;
  let dragging = false;
  let startX, startY, startLeft, startTop, startWidth, startHeight;

  /**
   * 初始化应用
   */
  async function init() {
    try {
      const data = await electronAPI.getData();
      // 确保 notes 数组只有一个便签
      if (data.notes && data.notes.length > 0) {
        notes = [data.notes[0]]; // 只取第一个
      } else {
        notes = [DEFAULT_NOTE];
      }
      deletedNotes = data.deletedNotes || [];
      if (data.settings) {
        settings = {
          ...settings,
          ...data.settings
        };
      }
    } catch (err) {
      console.error('加载数据失败，使用默认便签', err);
      notes = [DEFAULT_NOTE];
      deletedNotes = [];
    }

    try {
      electronAPI.setAutoLaunch(settings.autoLaunch);
    } catch (err) {
      console.error('设置开机启动失败', err);
    }

    applySettings();
    // 加载便签内容
    noteContent.value = notes[0].content || '';

    // 添加按钮事件监听器
    addBtn.addEventListener('click', clearCurrentNote);
    histBtn.addEventListener('click', showHistoryModal);
    setBtn.addEventListener('click', showSettingsModal);
    minimizeBtn.addEventListener('click', () => {
      try {
        electronAPI.minimizeWindow();
      } catch (err) {
        console.error('最小化失败', err);
      }
    });

    // 添加内容输入事件监听器
    noteContent.addEventListener('input', (e) => {
      notes[0].content = e.target.value;
      saveData();
    });

    // 添加拖动功能
    const toolbar = noteCard.querySelector('.note-toolbar');
    toolbar.addEventListener('mousedown', startDrag);

    // 添加调整大小功能
    resizeHandle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      startResize(e);
    });

    closeModal.addEventListener('click', hideHistoryModal);
    closeSettings.addEventListener('click', hideSettingsModal);

    opacitySlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      opacityValue.textContent = val.toFixed(2);
      settings.opacity = val;
      applySettings();
      saveData();
    });

    bgColorPicker.addEventListener('input', (e) => {
      settings.bgColor = e.target.value;
      applySettings();
      saveData();
    });

    colorPicker.addEventListener('input', (e) => {
      settings.textColor = e.target.value;
      applySettings();
      saveData();
    });

    autoLaunchSetting.addEventListener('change', (e) => {
      settings.autoLaunch = e.target.checked;
      try {
        electronAPI.setAutoLaunch(settings.autoLaunch);
      } catch (err) {
        console.error('设置开机启动失败', err);
      }
      saveData();
    });

    window.addEventListener('click', (e) => {
      if (e.target === historyModal) hideHistoryModal();
      if (e.target === settingsModal) hideSettingsModal();
    });

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }

  /**
   * 开始拖动
   * @param {MouseEvent} e 鼠标事件
   */
  function startDrag(e) {
    e.preventDefault();
    e.stopPropagation();
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = noteCard.getBoundingClientRect();
    startLeft = rect.left;
    startTop = rect.top;
    document.body.style.userSelect = 'none';
  }

  /**
   * 开始调整大小
   * @param {MouseEvent} e 鼠标事件
   */
  function startResize(e) {
    resizing = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = noteCard.getBoundingClientRect();
    startWidth = rect.width;
    startHeight = rect.height;
    document.body.style.userSelect = 'none';
  }

  /**
   * 鼠标移动事件处理
   * @param {MouseEvent} e 鼠标事件
   */
  function onMouseMove(e) {
    if (dragging) {
      e.preventDefault();
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      let newLeft = startLeft + dx;
      let newTop = startTop + dy;

      // 限制在屏幕内
      const screenWidth = window.innerWidth;
      const screenHeight = window.innerHeight;
      const cardWidth = noteCard.offsetWidth;
      const cardHeight = noteCard.offsetHeight;

      // 允许便签稍微超出屏幕边缘，以便完全靠近边框
      newLeft = Math.max(-20, Math.min(screenWidth - cardWidth + 20, newLeft));
      newTop = Math.max(-30, Math.min(screenHeight - cardHeight, newTop));

      noteCard.style.left = newLeft + 'px';
      noteCard.style.top = newTop + 'px';
    } else if (resizing) {
      e.preventDefault();

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      let newWidth = startWidth + dx;
      let newHeight = startHeight + dy;

      // 应用最小和最大限制
      newWidth = Math.min(600, Math.max(150, newWidth));
      newHeight = Math.min(600, Math.max(150, newHeight));

      // 确保不超出屏幕
      const screenWidth = window.innerWidth;
      const screenHeight = window.innerHeight;
      const currentLeft = parseFloat(noteCard.style.left) || 0;
      const currentTop = parseFloat(noteCard.style.top) || 0;

      // 允许便签左侧和右侧稍微超出屏幕边缘，以便完全靠近边框
      if (currentLeft + newWidth > screenWidth + 10) {
        newWidth = screenWidth - currentLeft + 10;
      }
      // 确保便签底部不会超出屏幕
      if (currentTop + newHeight > screenHeight) {
        newHeight = screenHeight - currentTop;
      }

      noteCard.style.width = newWidth + 'px';
      noteCard.style.height = newHeight + 'px';
    }
  }

  /**
   * 鼠标释放事件处理
   * @param {MouseEvent} e 鼠标事件
   */
  function onMouseUp(e) {
    if (resizing || dragging) {
      resizing = false;
      dragging = false;
      document.body.style.userSelect = '';
    }
  }

  /**
   * 将十六进制颜色转换为RGB
   * @param {string} hex 十六进制颜色字符串
   * @returns {string} RGB颜色值，格式为"r, g, b"
   */
  function hexToRgb(hex) {
    // 移除#号
    hex = hex.replace(/^#/, '');
    // 解析颜色值
    const bigint = parseInt(hex, 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return `${r}, ${g}, ${b}`;
  }

  /**
   * 应用设置
   */
  function applySettings() {
    document.documentElement.style.setProperty('--card-opacity', settings.opacity);
    document.documentElement.style.setProperty('--bg-color', settings.bgColor);
    document.documentElement.style.setProperty('--bg-color-rgb', hexToRgb(settings.bgColor));
    document.documentElement.style.setProperty('--text-color', settings.textColor);
    if (opacitySlider) opacitySlider.value = settings.opacity;
    if (opacityValue) opacityValue.textContent = settings.opacity.toFixed(2);
    if (bgColorPicker) bgColorPicker.value = settings.bgColor;
    if (colorPicker) colorPicker.value = settings.textColor;
    if (autoLaunchSetting) autoLaunchSetting.checked = settings.autoLaunch;
  }

  /**
   * 保存数据
   */
  function saveData() {
    try {
      electronAPI.saveData({ notes, deletedNotes, settings });
    } catch (err) {
      console.error('保存数据失败', err);
    }
  }

  /**
   * 显示设置模态框
   */
  function showSettingsModal() {
    settingsModal.style.display = 'flex';
  }

  /**
   * 隐藏设置模态框
   */
  function hideSettingsModal() {
    settingsModal.style.display = 'none';
  }

  /**
   * 清空当前便签内容（相当于新建空白）
   */
  function clearCurrentNote() {
    if (notes.length === 0) {
      notes = [{ id: 'note_' + Date.now(), content: '' }];
    } else {
      if (notes[0].content.trim() !== '') {
        const oldNote = { 
          ...notes[0],
          deletedAt: new Date().toISOString() // 添加删除时间
        };
        deletedNotes.push(oldNote);
      }
      // 为新便签生成唯一ID
      notes = [{ id: 'note_' + Date.now(), content: '' }];
    }
    noteContent.value = '';
    saveData();
    noteContent.focus();
  }

  /**
   * 显示历史模态框
   */
  function showHistoryModal() {
    renderDeletedList();
    historyModal.style.display = 'flex';
  }

  /**
   * 隐藏历史模态框
   */
  function hideHistoryModal() {
    historyModal.style.display = 'none';
  }

  /**
   * 格式化时间
   * @param {string} isoString ISO格式的时间字符串
   * @returns {string} 格式化后的时间字符串
   */
  function formatTime(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  /**
   * 渲染删除的便签列表
   */
  function renderDeletedList() {
    if (deletedNotes.length === 0) {
      deletedList.innerHTML = '<div class="empty-history">暂无历史便签</div>';
      return;
    }
    // 按照删除时间倒序排序，最近的在最上面
    const sortedNotes = [...deletedNotes].sort((a, b) => {
      const timeA = a.deletedAt ? new Date(a.deletedAt).getTime() : 0;
      const timeB = b.deletedAt ? new Date(b.deletedAt).getTime() : 0;
      return timeB - timeA; // 倒序
    });
    deletedList.innerHTML = '';
    sortedNotes.forEach(note => {
      const item = document.createElement('div');
      item.className = 'history-item';
      
      // 便签内容
      const content = document.createElement('div');
      content.className = 'history-content';
      content.textContent = note.content || '(空)';
      
      // 删除时间
      const time = document.createElement('div');
      time.className = 'history-time';
      // 确保即使没有deletedAt属性也显示时间（为了测试）
      time.textContent = note.deletedAt ? formatTime(note.deletedAt) : '无删除时间';
      
      // 操作按钮
      const actions = document.createElement('div');
      actions.className = 'history-actions';
      const restoreBtn = document.createElement('button');
      restoreBtn.className = 'restore-btn';
      restoreBtn.textContent = '↩️ 恢复';
      restoreBtn.addEventListener('click', () => restoreNoteById(note.id));
      const deletePermBtn = document.createElement('button');
      deletePermBtn.className = 'delete-perm-btn';
      deletePermBtn.textContent = '🗑️ 删除';
      deletePermBtn.addEventListener('click', () => permanentlyDeleteNoteById(note.id));
      actions.appendChild(restoreBtn);
      actions.appendChild(deletePermBtn);
      
      item.appendChild(content);
      // 总是添加时间元素，即使为空
      item.appendChild(time);
      item.appendChild(actions);
      deletedList.appendChild(item);
    });
  }

  /**
   * 恢复历史便签：将当前便签移入历史，然后将选中的历史便签设为当前
   * @param {string} id 便签ID
   */
  function restoreNoteById(id) {
    const noteIndex = deletedNotes.findIndex(n => n.id === id);
    if (noteIndex === -1) return;
    const restoredNote = deletedNotes[noteIndex];
    if (notes.length > 0 && notes[0].content.trim() !== '') {
      // 添加删除时间
      deletedNotes.push({ 
        ...notes[0],
        deletedAt: new Date().toISOString()
      });
    }
    deletedNotes.splice(noteIndex, 1);
    notes = [restoredNote];
    noteContent.value = restoredNote.content || '';
    renderDeletedList();
    saveData();
  }

  /**
   * 永久删除历史便签
   * @param {string} id 便签ID
   */
  function permanentlyDeleteNoteById(id) {
    deletedNotes = deletedNotes.filter(n => n.id !== id);
    renderDeletedList();
    saveData();
  }

  // 初始化应用
  init();
})();