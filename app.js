/* ROXY V3 — UI & In-App / System Notifications Controller */
(function () {
  const DATA = window.ROXY_DATA;
  const ENGINE = window.ROXY_ENGINE;

  let state = ENGINE.loadState();
  let remainingSec = 45 * 60;
  let timerId = null;

  function playBeep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch (e) {}
  }

  function notify(msg, systemTitle) {
    const el = document.getElementById('toast');
    if (el) {
      el.textContent = msg;
      el.classList.add('show');
      setTimeout(() => el.classList.remove('show'), 2800);
    }
    if (state.notificationsEnabled) {
      playBeep();
      if ('Notification' in window && Notification.permission === 'granted' && systemTitle) {
        try {
          new Notification(systemTitle, {
            body: msg,
            tag: 'roxy-v3-notif'
          });
        } catch (e) {}
      }
    }
  }

  async function enableNotifications() {
    state.notificationsEnabled = true;
    ENGINE.persistState(state);
    if (!('Notification' in window)) {
      notify('تم تفعيل التنبيهات الصوتية والمرئية داخل التطبيق');
      renderNotificationStatus();
      return;
    }
    if (Notification.permission === 'granted') {
      notify('إشعارات ROXY تعمل الآن داخل وخارج الموقع بنجاح!', 'ROXY V3 — الإشعارات مفعّلة');
    } else if (Notification.permission !== 'denied') {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        notify('تم تفعيل إشعارات المتصفح والنظام بنجاح!', 'ROXY V3 — أهلاً بك');
      } else {
        notify('تم تفعيل التنبيهات داخل الموقع (اسمح بالإشعارات من إعدادات المتصفح للخارج)');
      }
    } else {
      notify('التنبيهات الداخلية مفعّلة (إشعارات المتصفح محظورة من إعدادات الجهاز)');
    }
    renderNotificationStatus();
  }

  function renderNotificationStatus() {
    const btn = document.getElementById('notif-toggle-btn');
    const statusText = document.getElementById('notif-status-text');
    const timeInput = document.getElementById('notif-time-input');
    if (!btn || !statusText) return;

    if (timeInput) timeInput.value = state.reminderTime || '17:00';

    const browserPerm = ('Notification' in window) ? Notification.permission : 'unsupported';
    if (state.notificationsEnabled) {
      btn.textContent = 'إيقاف الإشعارات';
      btn.classList.remove('btn-primary');
      statusText.innerHTML = `<span class="notif-badge-dot"></span>مفعّلة (داخل التطبيق${browserPerm === 'granted' ? ' + إشعارات النظام' : ''})`;
    } else {
      btn.textContent = 'تفعيل الإشعارات';
      btn.classList.add('btn-primary');
      statusText.textContent = 'متوقفة حاليًا — فعّلها للتذكير بموعد المذاكرة وانتهاء الجلسات';
    }
  }

  function startReminderWatcher() {
    setInterval(() => {
      if (!state.notificationsEnabled || !state.reminderTime) return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const today = ENGINE.todayISO();
      if (hhmm === state.reminderTime && state.lastReminderDate !== today) {
        state.lastReminderDate = today;
        ENGINE.persistState(state);
        const dueCount = state.reviewsDue.filter(r => r.dueDate <= today).length;
        notify(
          `حان موعد جلسة المذاكرة اليومية! لديك ${dueCount} مراجعة مستحقة اليوم.`,
          'ROXY V3 — تذكير المذاكرة اليومي'
        );
      }
    }, 20000);
  }

  function renderHeaderAndKpis() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const lowBtn = document.getElementById('toggle-low-energy');
    lowBtn.textContent = state.lowEnergy ? 'طاقة منخفضة: مفعّل' : 'طاقة منخفضة: إيقاف';
    lowBtn.classList.toggle('btn-primary', state.lowEnergy);

    const daysLeft = Math.max(0, Math.ceil((DATA.EXAM_DATE - new Date()) / (1000 * 60 * 60 * 24)));
    document.getElementById('days-left').textContent = `${daysLeft} يوم`;
    document.getElementById('current-phase').textContent = ENGINE.getCurrentPhase();

    const cap = ENGINE.getDailyCap(state);
    document.getElementById('daily-cap-text').textContent = `${cap} د`;
    document.getElementById('minutes-kpi').textContent = `${state.minutesToday} / ${cap} د`;
    document.getElementById('minutes-bar').style.width = `${Math.min(100, (state.minutesToday / cap) * 100)}%`;
  }

  function renderTodayTab() {
    const lesson = state.lessons.find(l => l.id === state.todayLessonId) || state.lessons[0];
    const subj = DATA.SUBJECTS.find(s => s.id === lesson.subject);

    document.getElementById('today-badge').textContent = `${subj.name} • ${lesson.chapter}`;
    document.getElementById('today-title').textContent = lesson.title;
    document.getElementById('today-meta').textContent =
      `${lesson.teacher} • ${lesson.duration} • إنجاز الدرس: ${ENGINE.calcLessonProgress(lesson)}%`;
    document.getElementById('today-prereq').textContent = lesson.prereq;
    document.getElementById('today-after').textContent = `بعد المشاهدة: ${lesson.afterWatch}`;
    document.getElementById('today-link').href = lesson.url;
    document.getElementById('today-notes').value = lesson.notes || '';

    document.getElementById('chk-watch').textContent = lesson.steps.watch ? '✓ 30% مشاهدة وتدوين' : '○ 30% مشاهدة وتدوين';
    document.getElementById('chk-summary').textContent = lesson.steps.summary ? '✓ 20% ملخصي بأسلوبي' : '○ 20% ملخصي بأسلوبي';
    document.getElementById('chk-practice').textContent = lesson.steps.practice ? '✓ 50% حل أسئلة وأخطاء' : '○ 50% حل أسئلة وأخطاء';

    const today = ENGINE.todayISO();
    const due = state.reviewsDue.filter(r => r.dueDate <= today);
    document.getElementById('due-badge').textContent = `${due.length}`;
    const dueBox = document.getElementById('due-list');
    dueBox.innerHTML = due.length
      ? due.map(r => {
          const s = DATA.SUBJECTS.find(x => x.id === r.subject);
          return `
            <div class="item-card glass-sub" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <div style="min-width:0;">
                <div style="font-size:13px; font-weight:700;">${r.title}</div>
                <div class="muted">${s ? s.name : r.subject}</div>
              </div>
              <button class="btn btn-success btn-sm" style="flex-shrink:0;" data-rev-id="${r.id}">تمت</button>
            </div>
          `;
        }).join('')
      : '<div class="muted">لا توجد مراجعات مستحقة اليوم.</div>';

    dueBox.querySelectorAll('[data-rev-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.revId;
        const item = state.reviewsDue.find(x => x.id === id);
        if (!item) return;
        const res = ENGINE.scheduleNextReview(item);
        if (res.done) {
          state.reviewsDue = state.reviewsDue.filter(x => x.id !== id);
          notify('تم تثبيت النقطة بالكامل');
        } else {
          notify(`المراجعة القادمة بعد ${res.nextDays} أيام`);
        }
        render();
      });
    });
  }

  function renderFoundationsTab() {
    const chips = document.getElementById('symbol-chips');
    const filters = [{ id: 'all', name: 'الكل' }].concat(DATA.SUBJECTS);
    chips.innerHTML = filters.map(f => `
      <button class="chip ${f.id === state.symbolFilter ? 'active' : ''}" data-sym-filter="${f.id}">${f.name}</button>
    `).join('');

    chips.querySelectorAll('[data-sym-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.symbolFilter = btn.dataset.symFilter;
        renderFoundationsTab();
        ENGINE.persistState(state);
      });
    });

    const list = DATA.FOUNDATION_SYMBOLS.filter(item =>
      state.symbolFilter === 'all' ? true : item.subject === state.symbolFilter
    );

    document.getElementById('symbols-list').innerHTML = list.map(item => {
      const s = DATA.SUBJECTS.find(x => x.id === item.subject);
      return `
        <div class="item-card glass-sub">
          <div style="margin-bottom:8px;">
            <span class="badge badge-foundation">${s ? s.name : ''} • ${item.category}</span>
          </div>
          <div class="symbol-box">
            <div class="symbol-code">${item.symbol}</div>
            <div class="symbol-meaning">${item.arabicMeaning}</div>
          </div>
          <div class="muted">${item.explanation}</div>
        </div>
      `;
    }).join('');
  }

  function renderSubjectsTab() {
    const chips = document.getElementById('subject-chips');
    chips.innerHTML = DATA.SUBJECTS.map(s => `
      <button class="chip ${s.id === state.selectedSubject ? 'active' : ''}" data-subj="${s.id}">${s.name}</button>
    `).join('');

    chips.querySelectorAll('[data-subj]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedSubject = btn.dataset.subj;
        render();
      });
    });

    const subj = DATA.SUBJECTS.find(s => s.id === state.selectedSubject) || DATA.SUBJECTS[0];
    const lessons = state.lessons.filter(l => l.subject === subj.id);
    const fLessons = lessons.filter(l => l.stage === 'foundation');
    const cLessons = lessons.filter(l => l.stage === 'curriculum');

    const avg = arr => arr.length
      ? Math.round(arr.reduce((sum, l) => sum + ENGINE.calcLessonProgress(l), 0) / arr.length)
      : 0;

    const fPct = avg(fLessons);
    const cPct = avg(cLessons);

    document.getElementById('subject-card').innerHTML = `
      <h2 style="margin:0 0 4px; font-size:19px;">${subj.name}</h2>
      <div class="muted">المدرس: ${subj.teacher}</div>
      <div class="muted">المرجع الأساسي: ${subj.primaryBook} • الخارجي: ${subj.externalBook}</div>
      <div class="muted">توقيت المرجع الخارجي: ${subj.whenBook}</div>
      <div style="margin-top:10px; display:flex; justify-content:space-between; font-size:12px;">
        <span>تقدم التأسيس من الصفر</span><strong class="num">${fPct}%</strong>
      </div>
      <div class="bar-track"><div class="bar-fill amber" style="width:${fPct}%"></div></div>
      <div style="margin-top:10px; display:flex; justify-content:space-between; font-size:12px;">
        <span>تقدم المنهج والتدريب</span><strong class="num">${cPct}%</strong>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${cPct}%"></div></div>
    `;

    document.getElementById('lessons-list').innerHTML = lessons.map(l => `
      <div class="item-card glass-sub">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
          <span class="badge ${l.stage === 'foundation' ? 'badge-foundation' : 'badge-curriculum'}">${l.chapter}</span>
          <strong class="num" style="font-size:12px;">${ENGINE.calcLessonProgress(l)}%</strong>
        </div>
        <div style="font-size:14px; font-weight:700; margin:6px 0 4px;">${l.title}</div>
        <div class="muted">${l.teacher} • ${l.duration}</div>
        <div class="prereq-note">${l.prereq}</div>
        <div class="muted" style="margin-bottom:10px;">بعد الشرح: ${l.afterWatch}</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <a href="${l.url}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">▶ أحدث شرح (2027)</a>
          <button class="btn btn-sm" data-pick-lesson="${l.id}">اجعله درس اليوم</button>
        </div>
      </div>
    `).join('');

    document.querySelectorAll('[data-pick-lesson]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.todayLessonId = btn.dataset.pickLesson;
        setTab('today');
        render();
        notify('تم تعيين درس اليوم');
      });
    });

    document.getElementById('portal-box').innerHTML = `
      <div style="font-size:13px; font-weight:700; margin-bottom:4px;">${DATA.OFFICIAL_MINISTRY_PORTAL.name}</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
        <a href="${DATA.OFFICIAL_MINISTRY_PORTAL.booksUrl}" target="_blank" rel="noopener" class="btn btn-sm">المكتبة الإلكترونية</a>
        <a href="${DATA.OFFICIAL_MINISTRY_PORTAL.secBooksUrl}" target="_blank" rel="noopener" class="btn btn-sm">كتب الثانوي العام</a>
      </div>
    `;
  }

  function renderErrorsTab() {
    const active = state.errors.filter(e => !e.resolved);
    document.getElementById('errors-count').textContent = `${active.length}`;
    const list = document.getElementById('errors-list');
    list.innerHTML = active.length
      ? active.map(e => {
          const s = DATA.SUBJECTS.find(x => x.id === e.subject);
          return `
            <div class="item-card glass-sub">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="badge badge-danger">${s ? s.name : e.subject}</span>
                <span class="muted">${e.reason}</span>
              </div>
              <div style="font-size:14px; font-weight:700; margin:6px 0 8px;">${e.topic}</div>
              <button class="btn btn-success btn-sm" data-resolve-err="${e.id}">تم تصحيحه وإتقانه</button>
            </div>
          `;
        }).join('')
      : '<div class="card glass-panel muted">لا توجد أخطاء نشطة حاليًا.</div>';

    list.querySelectorAll('[data-resolve-err]').forEach(btn => {
      btn.addEventListener('click', () => {
        const err = state.errors.find(x => x.id === btn.dataset.resolveErr);
        if (err) err.resolved = true;
        render();
        notify('تم تحديث دفتر الأخطاء');
      });
    });
  }

  function renderReportTab() {
    const overall = Math.round(
      state.lessons.reduce((sum, l) => sum + ENGINE.calcLessonProgress(l), 0) / state.lessons.length
    );
    const fullDone = state.lessons.filter(l => ENGINE.calcLessonProgress(l) === 100).length;

    document.getElementById('report-kpis').innerHTML = `
      <div class="kpi glass-sub">
        <div class="muted">نسبة الإنجاز الفعلي</div>
        <div class="kpi-value num">${overall}%</div>
        <div class="muted num">مكتمل 100%: ${fullDone} / ${state.lessons.length}</div>
      </div>
      <div class="kpi glass-sub">
        <div class="muted">وقت الأسبوع المسجل</div>
        <div class="kpi-value num">${state.weeklyMinutes} د</div>
        <div class="muted num">اليوم: ${state.minutesToday} د</div>
      </div>
    `;

    document.getElementById('schedule-list').innerHTML = DATA.WEEKLY_SCHEDULE.map(row => `
      <div class="item-card glass-sub" style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <strong>${row.day}</strong>
        <span class="muted num">${row.plan}</span>
      </div>
    `).join('');
  }

  function setTab(tab) {
    state.activeTab = tab;
    ['today', 'foundations', 'subjects', 'errors', 'report'].forEach(id => {
      const el = document.getElementById(`view-${id}`);
      if (el) el.classList.toggle('hidden', id !== tab);
    });
    document.querySelectorAll('.dock-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    ENGINE.persistState(state);
  }

  function renderTimer() {
    const m = Math.floor(remainingSec / 60);
    const s = remainingSec % 60;
    document.getElementById('timer-text').textContent =
      `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function render() {
    renderHeaderAndKpis();
    renderNotificationStatus();
    renderTodayTab();
    renderFoundationsTab();
    renderSubjectsTab();
    renderErrorsTab();
    renderReportTab();
    renderTimer();
    ENGINE.persistState(state);
  }

  function bindEvents() {
    document.querySelectorAll('.dock-btn').forEach(btn => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    document.getElementById('toggle-low-energy').addEventListener('click', () => {
      state.lowEnergy = !state.lowEnergy;
      remainingSec = (state.lowEnergy ? 25 : 45) * 60;
      render();
      notify(state.lowEnergy ? 'وضع الطاقة المنخفضة مفعّل' : 'الوضع الأساسي مفعّل');
    });

    document.getElementById('toggle-theme').addEventListener('click', () => {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      render();
    });

    document.getElementById('notif-toggle-btn').addEventListener('click', () => {
      if (state.notificationsEnabled) {
        state.notificationsEnabled = false;
        ENGINE.persistState(state);
        renderNotificationStatus();
        notify('تم إيقاف الإشعارات');
      } else {
        enableNotifications();
      }
    });

    document.getElementById('notif-test-btn').addEventListener('click', () => {
      if (!state.notificationsEnabled) {
        enableNotifications();
      } else {
        notify('تجربة إشعار ناجحة! هكذا ستصلك تنبيهات المذاكرة والمراجعة.', 'ROXY V3 — إشعار تجريبي');
      }
    });

    document.getElementById('notif-time-input').addEventListener('change', e => {
      state.reminderTime = e.target.value || '17:00';
      state.lastReminderDate = '';
      ENGINE.persistState(state);
      notify(`تم ضبط التذكير اليومي الساعة ${state.reminderTime}`);
    });

    ['watch', 'summary', 'practice'].forEach(stepKey => {
      document.getElementById(`chk-${stepKey}`).addEventListener('click', () => {
        const lesson = state.lessons.find(l => l.id === state.todayLessonId) || state.lessons[0];
        lesson.steps[stepKey] = !lesson.steps[stepKey];
        render();
      });
    });

    document.getElementById('save-notes').addEventListener('click', () => {
      const lesson = state.lessons.find(l => l.id === state.todayLessonId) || state.lessons[0];
      lesson.notes = document.getElementById('today-notes').value;
      ENGINE.persistState(state);
      notify('تم حفظ ملخص الدرس');
    });

    document.getElementById('next-lesson').addEventListener('click', () => {
      const idx = state.lessons.findIndex(l => l.id === state.todayLessonId);
      state.todayLessonId = state.lessons[(idx + 1) % state.lessons.length].id;
      render();
    });

    document.getElementById('timer-start').addEventListener('click', () => {
      if (timerId) return;
      timerId = setInterval(() => {
        if (remainingSec > 0) {
          remainingSec--;
          renderTimer();
        } else {
          clearInterval(timerId);
          timerId = null;
          const minsDone = state.lowEnergy ? 25 : 45;
          const res = ENGINE.addMinutesSafely(state, minsDone);
          remainingSec = minsDone * 60;
          render();
          notify(
            res.capReached ? `وصلت للحد اليومي (${res.cap} د)` : `انتهت الجلسة! تم تسجيل +${res.added} دقيقة`,
            'ROXY V3 — انتهت جلسة المذاكرة'
          );
        }
      }, 1000);
    });

    document.getElementById('timer-pause').addEventListener('click', () => {
      clearInterval(timerId);
      timerId = null;
    });

    document.getElementById('timer-add15').addEventListener('click', () => {
      const res = ENGINE.addMinutesSafely(state, 15);
      render();
      notify(
        res.capReached ? `وصلت للحد اليومي (${res.cap} د)` : `تم تسجيل +${res.added} دقيقة`,
        'ROXY V3 — تحديث الوقت'
      );
    });

    document.getElementById('add-error-btn').addEventListener('click', () => {
      const topic = document.getElementById('err-topic').value.trim();
      if (!topic) return notify('اكتب فكرة السؤال أو الدرس أولًا');
      const subject = document.getElementById('err-subject').value;
      const reason = document.getElementById('err-reason').value;
      state.errors.unshift({
        id: `err-${Date.now()}`,
        subject,
        topic,
        reason,
        resolved: false
      });
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      state.reviewsDue.push({
        id: `rev-${Date.now()}`,
        subject,
        title: `مراجعة خطأ: ${topic}`,
        dueDate: tomorrow.toISOString().slice(0, 10),
        intervalIndex: 0
      });
      document.getElementById('err-topic').value = '';
      render();
      notify('تمت الإضافة وجدولة المراجعة بعد يوم');
    });

    document.getElementById('export-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `roxy-v3-${ENGINE.todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('import-btn').addEventListener('click', () => {
      document.getElementById('import-input').click();
    });

    document.getElementById('import-input').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          state = Object.assign({}, ENGINE.createInitialState(), JSON.parse(reader.result));
          render();
          notify('تم استيراد البيانات');
        } catch (err) {
          notify('ملف غير صالح');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('reset-btn').addEventListener('click', () => {
      if (!confirm('إعادة ضبط كل البيانات والبدء من جديد؟')) return;
      state = ENGINE.createInitialState();
      remainingSec = 45 * 60;
      render();
      notify('تمت إعادة الضبط');
    });
  }

  bindEvents();
  startReminderWatcher();
  setTab(state.activeTab);
  render();
})();
