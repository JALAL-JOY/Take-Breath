/* ==========================================================================
   TAKE BREATH — Core Interactive Logic & Dual-Journey Engine
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // --------------------------------------------------------------------------
  // 1. IndexedDB + LocalStorage Hybrid Persistence Engine
  // --------------------------------------------------------------------------
  const DB = {
    dbName: 'TakeBreathDB',
    dbVersion: 1,
    storeName: 'state_store',
    db: null,

    // Initialize IndexedDB
    init() {
      return new Promise((resolve) => {
        try {
          const request = indexedDB.open(this.dbName, this.dbVersion);
          request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(this.storeName)) {
              db.createObjectStore(this.storeName);
            }
          };
          request.onsuccess = (e) => {
            this.db = e.target.result;
            resolve(true);
          };
          request.onerror = () => {
            console.warn("IndexedDB failed to load. Falling back to LocalStorage.");
            resolve(false);
          };
        } catch (err) {
          console.warn("IndexedDB not supported. Falling back to LocalStorage.");
          resolve(false);
        };
      });
    },

    // Retrieve state from DB
    async get(key) {
      if (!this.db) return null;
      return new Promise((resolve) => {
        try {
          const transaction = this.db.transaction([this.storeName], 'readonly');
          const store = transaction.objectStore(this.storeName);
          const request = store.get(key);
          request.onsuccess = (e) => resolve(request.result || null);
          request.onerror = () => resolve(null);
        } catch (err) {
          resolve(null);
        }
      });
    },

    // Save state to DB
    async set(key, val) {
      if (!this.db) return false;
      return new Promise((resolve) => {
        try {
          const transaction = this.db.transaction([this.storeName], 'readwrite');
          const store = transaction.objectStore(this.storeName);
          const request = store.put(val, key);
          request.onsuccess = () => resolve(true);
          request.onerror = () => resolve(false);
        } catch (err) {
          resolve(false);
        }
      });
    }
  };

  // State Schema
  let state = {
    activeJourney: 'breath', // 'breath' (Take Breath) or 'digital' (Digital Detox)
    journeys: {
      breath: {
        successDays: [],
        monthlyPlan: {},
        maxStreak: 0,
        lastCheckin: null,
        unlockedMilestones: []
      },
      digital: {
        successDays: [],
        monthlyPlan: {},
        maxStreak: 0,
        lastCheckin: null,
        unlockedMilestones: []
      }
    }
  };

  const STORAGE_KEY = 'take_breath_data_store';

  // Load state using hybrid storage
  async function loadState() {
    let loadedState = null;
    
    // 1. Try to fetch from IndexedDB
    const isDbConnected = await DB.init();
    if (isDbConnected) {
      loadedState = await DB.get('app_state');
    }

    // 2. Fallback to LocalStorage
    if (!loadedState) {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          loadedState = JSON.parse(stored);
        }
      } catch (e) {
        console.error("LocalStorage load error:", e);
      }
    }

    if (loadedState) {
      // 3. Schema Migrations (Port old single journey records to the new dual journeys)
      if (loadedState.successDays && !loadedState.journeys) {
        state.journeys.breath.successDays = loadedState.successDays || [];
        state.journeys.breath.monthlyPlan = loadedState.monthlyPlan || {};
        state.journeys.breath.maxStreak = loadedState.maxStreak || 0;
        state.journeys.breath.lastCheckin = loadedState.lastCheckin || null;
        state.journeys.breath.unlockedMilestones = loadedState.unlockedMilestones || [];
      } else {
        // Normal deep copy
        state = { ...state, ...loadedState };
      }
    }
    
    // Set proper body class for styling depending on active journey
    if (state.activeJourney === 'digital') {
      document.body.classList.add('digital-detox-mode');
      document.getElementById('journey-btn-digital').classList.add('active');
      document.getElementById('journey-btn-breath').classList.remove('active');
    } else {
      document.body.classList.remove('digital-detox-mode');
      document.getElementById('journey-btn-breath').classList.add('active');
      document.getElementById('journey-btn-digital').classList.remove('active');
    }
  }

  // Save state using hybrid storage
  async function saveState() {
    // 1. Save to IndexedDB
    await DB.set('app_state', state);

    // 2. Keep LocalStorage in sync as fallback
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error("LocalStorage sync failed:", e);
    }
  }

  // Helper getter to fetch active journey data context
  function getActiveData() {
    return state.journeys[state.activeJourney];
  }

  // --------------------------------------------------------------------------
  // 2. Date Utilities
  // --------------------------------------------------------------------------
  const realToday = new Date();
  
  function toISOStringLocal(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const todayStr = toISOStringLocal(realToday);

  function parseLocalDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function formatReadableDate(dateStr) {
    const date = parseLocalDate(dateStr);
    return date.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  }

  let calendarYear = realToday.getFullYear();
  let calendarMonth = realToday.getMonth(); 
  let selectedDateStr = todayStr;

  // --------------------------------------------------------------------------
  // 3. UI Selectors
  // --------------------------------------------------------------------------
  const greetingText = document.getElementById('greeting-text');
  const motivationalSub = document.getElementById('motivational-sub');
  const currentStreakEl = document.getElementById('current-streak');
  const maxStreakEl = document.getElementById('max-streak');
  const completionRateEl = document.getElementById('completion-rate');
  const totalDaysEl = document.getElementById('total-days');
  const completionRing = document.getElementById('completion-ring');
  const lastCheckinBanner = document.getElementById('last-checkin-banner');
  const lastCheckinText = document.getElementById('last-checkin-text');
  const markSuccessBtn = document.getElementById('mark-success-btn');
  const relapseBtn = document.getElementById('relapse-btn');
  
  const monthYearLabel = document.getElementById('month-year-label');
  const prevMonthBtn = document.getElementById('prev-month-btn');
  const nextMonthBtn = document.getElementById('next-month-btn');
  const todayBtn = document.getElementById('today-btn');
  const calendarDaysContainer = document.getElementById('calendar-days-container');
  
  const plannerTitle = document.getElementById('planner-title');
  const selectedDateLabel = document.getElementById('selected-date-label');
  const dayTaskInput = document.getElementById('day-task-input');
  const saveTaskBtn = document.getElementById('save-task-btn');
  const planStatusDisplay = document.getElementById('plan-status-display');
  
  const timelineCountBadge = document.getElementById('timeline-count-badge');
  const monthlyTimeline = document.getElementById('monthly-timeline');
  const themeToggle = document.getElementById('theme-toggle');
  const loadingOverlay = document.getElementById('loading-overlay');

  // Multi-Journey Switcher Buttons
  const journeyBtnBreath = document.getElementById('journey-btn-breath');
  const journeyBtnDigital = document.getElementById('journey-btn-digital');

  // Gamification Badges Info
  const rankBadgeContainer = document.getElementById('rank-badge-container');
  const rankAvatarEmoji = document.getElementById('rank-avatar-emoji');
  const currentRankLabel = document.getElementById('current-rank-label');
  const mainHeroCard = document.getElementById('main-hero');

  // Milestone Celebration Overlay Modal
  const celebrationOverlay = document.getElementById('celebration-overlay');
  const celebrationIconBox = document.getElementById('celebration-icon-box');
  const celebrationTitle = document.getElementById('celebration-title');
  const celebrationRankName = document.getElementById('celebration-rank-name');
  const celebrationDesc = document.getElementById('celebration-desc');
  const celebrationDaysCount = document.getElementById('celebration-days-count');
  const celebrationRankBonus = document.getElementById('celebration-rank-bonus');
  const closeCelebrationBtn = document.getElementById('close-celebration-btn');

  // Motivational Wisdom Quotes Databases
  const quotesBreath = [
    { text: "Rule your mind or it will rule you.", author: "Horace" },
    { text: "Calmness is the cradle of power.", author: "Josiah Gilbert Holland" },
    { text: "Self-control is strength. Calmness is mastery.", author: "James Allen" },
    { text: "He who conquers himself is the mightiest warrior.", author: "Confucius" },
    { text: "You have power over your mind - not outside events. Realize this, and you will find strength.", author: "Marcus Aurelius" },
    { text: "Breathe in deeply to bring your mind home to your body.", author: "Thich Nhat Hanh" }
  ];

  const quotesDigital = [
    { text: "The price of anything is the amount of life you exchange for it.", author: "Henry David Thoreau" },
    { text: "Distraction is the enemy of focus, and focus is the gateway to mastery.", author: "Anonymous" },
    { text: "Technology is a useful servant but a dangerous master.", author: "Christian Lous Lange" },
    { text: "Control your screen, or your screen will control your focus.", author: "Anonymous" },
    { text: "Be present in this physical moment; it is the only one that truly exists.", author: "Calm Mind" },
    { text: "Look up from your phone; there is a beautiful world breathing around you.", author: "Anonymous" }
  ];

  // --------------------------------------------------------------------------
  // 4. Streak & Progress Calculations
  // --------------------------------------------------------------------------
  function calculateStreaks() {
    const data = getActiveData();

    if (!data.successDays || data.successDays.length === 0) {
      return { currentStreak: 0, maxStreak: data.maxStreak || 0 };
    }

    const sortedDays = [...new Set(data.successDays)]
      .map(parseLocalDate)
      .sort((a, b) => b - a); // Newest first

    let currentStreak = 0;
    const oneDayMs = 24 * 60 * 60 * 1000;

    const todayMidnight = new Date(realToday.getFullYear(), realToday.getMonth(), realToday.getDate());
    const yesterdayMidnight = new Date(todayMidnight.getTime() - oneDayMs);

    const newestSuccess = sortedDays[0];
    const isStreakActive = (newestSuccess >= yesterdayMidnight);
    const relapseTimestamp = data.lastRelapseDate ? parseLocalDate(data.lastRelapseDate).getTime() : 0;

    // Check if the newest successful day itself is before or on the reported relapse date
    if (isStreakActive && newestSuccess.getTime() > relapseTimestamp) {
      currentStreak = 1;
      let expectedDate = new Date(newestSuccess.getTime() - oneDayMs);

      for (let i = 1; i < sortedDays.length; i++) {
        // If this checked day falls on or before the reported relapse date, terminate current streak calculation
        if (sortedDays[i].getTime() <= relapseTimestamp) {
          break;
        }
        
        const diff = Math.abs(sortedDays[i] - expectedDate);
        if (diff < 1000 * 60 * 60 * 2) { 
          currentStreak++;
          expectedDate = new Date(sortedDays[i].getTime() - oneDayMs);
        } else if (sortedDays[i] > expectedDate) {
          continue;
        } else {
          break;
        }
      }
    } else {
      currentStreak = 0;
    }

    let maxStreak = data.maxStreak || 0;
    let tempStreak = 0;
    
    if (sortedDays.length > 0) {
      const ascDays = [...sortedDays].reverse();
      tempStreak = 1;
      let prevMidnight = ascDays[0];

      for (let i = 1; i < ascDays.length; i++) {
        const diff = ascDays[i] - prevMidnight;
        if (diff <= oneDayMs + 1000 * 60 * 60 * 2) {
          if (diff > 1000 * 60 * 60 * 2) { 
            tempStreak++;
          }
          prevMidnight = ascDays[i];
        } else {
          if (tempStreak > maxStreak) maxStreak = tempStreak;
          tempStreak = 1;
          prevMidnight = ascDays[i];
        }
      }
      if (tempStreak > maxStreak) maxStreak = tempStreak;
    }

    if (currentStreak > maxStreak) {
      maxStreak = currentStreak;
    }

    data.maxStreak = maxStreak;
    return { currentStreak, maxStreak };
  }

  function getMonthCompletionStats() {
    const data = getActiveData();
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    let completedCount = 0;

    if (data.successDays) {
      data.successDays.forEach(dayStr => {
        const date = parseLocalDate(dayStr);
        if (date.getFullYear() === calendarYear && date.getMonth() === calendarMonth) {
          completedCount++;
        }
      });
    }

    const percentage = daysInMonth > 0 ? Math.round((completedCount / daysInMonth) * 100) : 0;
    return { completedCount, totalDaysInMonth: daysInMonth, percentage };
  }

  // --------------------------------------------------------------------------
  // 5. Dynamic Gamification Rank Systems
  // --------------------------------------------------------------------------
  function calculateCurrentRank(streak) {
    const journey = state.activeJourney;

    if (streak < 30) {
      return {
        level: 0,
        name: "Initiate 🌱",
        emoji: "🌱",
        className: "rank-initiate",
        bonus: "Clean Slate"
      };
    } else if (streak < 90) {
      return {
        level: 1,
        name: journey === 'breath' ? "Breathe Master ⚡" : "Focus Master ⚡",
        emoji: "⚡",
        className: "rank-master",
        bonus: "Elevated Mind"
      };
    } else if (streak < 120) {
      return {
        level: 2,
        name: "Ascended Champion 🏆",
        emoji: "🏆",
        className: "rank-champion",
        bonus: "Willpower Diamond"
      };
    } else if (streak < 360) {
      return {
        level: 3,
        name: "Sovereign King 👑",
        emoji: "👑",
        className: "rank-king",
        bonus: "Absolute Royalty"
      };
    } else {
      return {
        level: 4,
        name: "Cosmic Monster 🌌",
        emoji: "🌌",
        className: "rank-monster",
        bonus: "Godlike Control"
      };
    }
  }

  // Function to apply rank layout shifts on the hero cards
  function updateHeroRankAuras(streak) {
    // Remove old classes
    mainHeroCard.classList.remove('hero-king-aura', 'hero-monster-aura');

    if (streak >= 360) {
      mainHeroCard.classList.add('hero-monster-aura');
    } else if (streak >= 120) {
      mainHeroCard.classList.add('hero-king-aura');
    }
  }

  // Check and trigger full-screen milestone overlay celebrations
  function checkMilestoneMilestones(streak) {
    const data = getActiveData();
    if (!data.unlockedMilestones) {
      data.unlockedMilestones = [];
    }

    const targets = [90, 120, 360];
    // Find if the current streak reaches a target that hasn't been popped yet
    const triggerTarget = targets.find(t => streak >= t && !data.unlockedMilestones.includes(t));

    if (triggerTarget) {
      // Open modal
      triggerCelebrationOverlay(triggerTarget);
      // Mark as unlocked so it only displays once
      data.unlockedMilestones.push(triggerTarget);
      saveState();
    }
  }

  // Dynamic Content Populate & Modal Opening for 90/120/360 milestones
  function triggerCelebrationOverlay(days) {
    celebrationDaysCount.textContent = days;
    const isBreath = state.activeJourney === 'breath';

    if (days === 90) {
      celebrationIconBox.innerHTML = "🏆";
      celebrationTitle.textContent = "LEGENDARY MILESTONE REACHED";
      celebrationRankName.textContent = "ASCENDED CHAMPION";
      celebrationDesc.textContent = isBreath
        ? "Sensational! You have reached 90 days clean. Your neural pathing has rewritten, your focus is sharp like diamond, and your mind is crystal clear. You are in the top 1% of disciplined minds."
        : "Incredible! 90 days free of mind-numbing scrolling and phone addiction. You have reclaimed your attention span, your time, and your productivity. Your focus is absolute.";
      celebrationRankBonus.textContent = "Willpower Diamond";
      closeCelebrationBtn.querySelector('span:first-child').textContent = "Claim My Glory";
    } else if (days === 120) {
      celebrationIconBox.innerHTML = "👑";
      celebrationTitle.textContent = "ROYAL ASCENSION DETECTED";
      celebrationRankName.textContent = "THE SOVEREIGN KING";
      celebrationDesc.textContent = isBreath
        ? "All hail! 120 Days clean. You have successfully conquered your deep biological impulses. You no longer chase cheap dopamine hits. You rule your body and your actions with absolute authority."
        : "Crown unlocked! 120 Days of phone control. You are no longer a slave to notifications, rings, and infinite feeds. You rule your device; it no longer rules you.";
      celebrationRankBonus.textContent = "Absolute Authority";
      closeCelebrationBtn.querySelector('span:first-child').textContent = "Claim My Crown";
    } else if (days === 360) {
      celebrationIconBox.innerHTML = "🌌";
      celebrationTitle.textContent = "GODLIKE DOMINANCE AWAKENED";
      celebrationRankName.textContent = "COSMIC MONSTER";
      celebrationDesc.textContent = isBreath
        ? "Unbelievable! 360 Days — almost an entire year of pure self-discipline. You have transitioned into a Cosmic Monster. Your willpower is an unbreakable force of nature. Nothing can distract or derail you now."
        : "Godlike! 360 Days of absolute focus. You have mastered your digital existence. You operate at peak human efficiency. You are a legend of attention control.";
      celebrationRankBonus.textContent = "Cosmic Monster Tier";
      closeCelebrationBtn.querySelector('span:first-child').textContent = "Awaken The Monster";
    }

    // Display modal
    celebrationOverlay.classList.remove('hidden');

    // Launch double multi-colored confetti firework blasts!
    const canvasWidth = window.innerWidth;
    const canvasHeight = window.innerHeight;
    launchConfetti(canvasWidth * 0.25, canvasHeight * 0.6);
    setTimeout(() => {
      launchConfetti(canvasWidth * 0.75, canvasHeight * 0.6);
    }, 400);
    setTimeout(() => {
      launchConfetti(canvasWidth * 0.5, canvasHeight * 0.4);
    }, 800);
  }

  // Close celebration modal event
  closeCelebrationBtn.addEventListener('click', () => {
    celebrationOverlay.classList.add('hidden');
    showToast("Milestone recorded. Keep ascending! ⚡", "success");
  });

  // --------------------------------------------------------------------------
  // 6. Dashboard Data Updates
  // --------------------------------------------------------------------------
  function updateDashboard() {
    const data = getActiveData();

    // 1. Dynamic Greeting
    const hour = realToday.getHours();
    if (hour < 12) {
      greetingText.textContent = "Good Morning";
    } else if (hour < 18) {
      greetingText.textContent = "Good Afternoon";
    } else {
      greetingText.textContent = "Good Evening";
    }

    // 2. Motivational sub quote Carousel depending on active journey
    const journeyQuotes = state.activeJourney === 'breath' ? quotesBreath : quotesDigital;
    const quoteIndex = Math.floor((realToday.getFullYear() + realToday.getMonth() + realToday.getDate()) % journeyQuotes.length);
    motivationalSub.textContent = `"${journeyQuotes[quoteIndex].text}" — ${journeyQuotes[quoteIndex].author}`;

    // 3. Streaks
    const { currentStreak, maxStreak } = calculateStreaks();
    currentStreakEl.textContent = currentStreak;
    maxStreakEl.textContent = maxStreak;

    // 4. Dynamic Ranks and Hero Auras
    const rankInfo = calculateCurrentRank(currentStreak);
    currentRankLabel.textContent = rankInfo.name;
    rankAvatarEmoji.textContent = rankInfo.emoji;

    // Clear old rank classes from container and apply new one
    rankBadgeContainer.className = "stat-box rank-badge-box " + rankInfo.className;
    updateHeroRankAuras(currentStreak);
    
    // 5. Milestone Overlay automatic check
    checkMilestoneMilestones(currentStreak);

    // 6. SVG Circular Progress Ring
    const stats = getMonthCompletionStats();
    completionRateEl.textContent = stats.percentage;
    totalDaysEl.textContent = data.successDays ? data.successDays.length : 0;

    const strokeDashOffset = 213.63 - (213.63 * stats.percentage) / 100;
    completionRing.style.strokeDasharray = "213.63";
    completionRing.style.strokeDashoffset = strokeDashOffset;

    // 7. Last Checkin Banner details
    const isTodaySuccess = data.successDays && data.successDays.includes(todayStr);
    
    if (data.successDays && data.successDays.length > 0) {
      const sorted = [...data.successDays].sort((a, b) => b.localeCompare(a));
      const latestDateStr = sorted[0];
      
      const journeyNoun = state.activeJourney === 'breath' ? 'X marked' : 'clean day';

      if (isTodaySuccess) {
        lastCheckinText.textContent = `Today successfully logged! Last ${journeyNoun}: ${formatReadableDate(latestDateStr)}`;
        lastCheckinBanner.style.borderColor = "var(--success-color)";
      } else if (latestDateStr === toISOStringLocal(new Date(realToday.getTime() - 24*60*60*1000))) {
        lastCheckinText.textContent = `Yesterday was logged successfully. Complete today to advance your streak!`;
        lastCheckinBanner.style.borderColor = "var(--accent-color)";
      } else {
        lastCheckinText.textContent = `Last successful ${journeyNoun} was: ${formatReadableDate(latestDateStr)}`;
        lastCheckinBanner.style.borderColor = "var(--panel-border)";
      }
    } else {
      const detoxGoal = state.activeJourney === 'breath' ? 'clean journey' : 'digital detox';
      lastCheckinText.textContent = `Start your ${detoxGoal} today! Tap the button below to log your first day.`;
      lastCheckinBanner.style.borderColor = "var(--panel-border)";
    }

    // 8. Large Main Button Checkin states
    if (isTodaySuccess) {
      markSuccessBtn.classList.remove('btn-primary');
      markSuccessBtn.classList.add('btn-secondary');
      markSuccessBtn.innerHTML = `<span>Logged Clean Today! 🔥</span> <span class="btn-icon">✓</span>`;
      markSuccessBtn.disabled = true;
    } else {
      markSuccessBtn.classList.remove('btn-secondary');
      markSuccessBtn.classList.add('btn-primary');
      const actionVerb = state.activeJourney === 'breath' ? 'Mark Today as Successful' : 'Log Phone Detox Today';
      markSuccessBtn.innerHTML = `<span>${actionVerb}</span> <span class="btn-icon">✨</span>`;
      markSuccessBtn.disabled = false;
    }
  }

  // --------------------------------------------------------------------------
  // 7. Calendar Rendering Engine
  // --------------------------------------------------------------------------
  function renderCalendar() {
    const data = getActiveData();
    calendarDaysContainer.innerHTML = '';

    const months = [
      "January", "February", "March", "April", "May", "June", 
      "July", "August", "September", "October", "November", "December"
    ];
    monthYearLabel.textContent = `${months[calendarMonth]} ${calendarYear}`;

    const firstDayIndexRaw = new Date(calendarYear, calendarMonth, 1).getDay();
    const firstDayIndex = firstDayIndexRaw === 0 ? 6 : firstDayIndexRaw - 1; 

    const totalDays = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const prevMonthTotalDays = new Date(calendarYear, calendarMonth, 0).getDate();

    // Fill previous filler days
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = prevMonthTotalDays - i;
      const dayCell = document.createElement('div');
      dayCell.className = 'calendar-day empty';
      dayCell.innerHTML = `<span class="day-number">${dayNum}</span>`;
      calendarDaysContainer.appendChild(dayCell);
    }

    // Populate active calendar days
    for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
      const cellDate = new Date(calendarYear, calendarMonth, dayNum);
      const cellDateStr = toISOStringLocal(cellDate);
      
      const dayCell = document.createElement('div');
      dayCell.className = 'calendar-day';
      
      if (cellDateStr === todayStr) {
        dayCell.classList.add('current');
      } else if (cellDate < realToday) {
        dayCell.classList.add('past');
      } else {
        dayCell.classList.add('future');
      }

      // Check success day from journey
      const isSuccess = data.successDays && data.successDays.includes(cellDateStr);
      if (isSuccess) {
        dayCell.classList.add('success');
      }

      // Check plan goal
      const hasPlan = data.monthlyPlan && !!data.monthlyPlan[cellDateStr];
      if (hasPlan) {
        dayCell.classList.add('has-plan');
      }

      if (cellDateStr === selectedDateStr) {
        dayCell.classList.add('selected');
      }

      // Draw inside day card
      if (isSuccess) {
        dayCell.innerHTML = `
          <span class="day-number">${dayNum}</span>
          <span class="day-x-mark">X</span>
        `;
      } else {
        dayCell.innerHTML = `<span class="day-number">${dayNum}</span>`;
      }

      dayCell.addEventListener('click', () => {
        document.querySelectorAll('.calendar-day.selected').forEach(el => {
          el.classList.remove('selected');
        });
        
        dayCell.classList.add('selected');
        selectedDateStr = cellDateStr;
        
        loadPlannerDay();

        // Focus input field instantly and place cursor at the end of the text
        dayTaskInput.focus();
        const val = dayTaskInput.value;
        dayTaskInput.value = '';
        dayTaskInput.value = val;
      });

      calendarDaysContainer.appendChild(dayCell);
    }

    // Fill tail filler days
    const currentCellsCount = firstDayIndex + totalDays;
    const totalGridCellsNeeded = currentCellsCount > 35 ? 42 : 35;
    const fillerCells = totalGridCellsNeeded - currentCellsCount;

    for (let dayNum = 1; dayNum <= fillerCells; dayNum++) {
      const dayCell = document.createElement('div');
      dayCell.className = 'calendar-day empty';
      dayCell.innerHTML = `<span class="day-number">${dayNum}</span>`;
      calendarDaysContainer.appendChild(dayCell);
    }
  }

  // --------------------------------------------------------------------------
  // 8. Planner Panel & Editor Systems
  // --------------------------------------------------------------------------
  function loadPlannerDay() {
    const data = getActiveData();
    const formattedLabel = formatReadableDate(selectedDateStr);
    selectedDateLabel.textContent = formattedLabel;

    const journeyLabel = state.activeJourney === 'breath' ? 'Take Breath' : 'Digital Detox';

    if (selectedDateStr === todayStr) {
      plannerTitle.innerHTML = `Daily Planner <span class="selected-date-badge" style="background: rgba(16, 185, 129, 0.1); border-color: rgba(16, 185, 129, 0.2); color: var(--success-color);">Today</span>`;
    } else if (parseLocalDate(selectedDateStr) < parseLocalDate(todayStr)) {
      plannerTitle.textContent = `${journeyLabel} — Past Goal`;
    } else {
      plannerTitle.textContent = `${journeyLabel} — Future Target`;
    }

    const savedGoal = (data.monthlyPlan && data.monthlyPlan[selectedDateStr]) || "";
    dayTaskInput.value = savedGoal;

    // Load Preview Status details
    if (savedGoal.trim()) {
      planStatusDisplay.className = "plan-status-active";
      
      const targetDate = parseLocalDate(selectedDateStr);
      const referenceToday = parseLocalDate(todayStr);
      
      if (selectedDateStr === todayStr) {
        planStatusDisplay.classList.add("plan-current");
        planStatusDisplay.innerHTML = `<strong>Today's Focus:</strong> ${savedGoal}`;
      } else if (targetDate < referenceToday) {
        planStatusDisplay.classList.add("plan-past");
        planStatusDisplay.innerHTML = `<strong>Past Goal Logged:</strong> ${savedGoal}`;
      } else {
        planStatusDisplay.classList.add("plan-future");
        planStatusDisplay.innerHTML = `<strong>Upcoming Target:</strong> ${savedGoal}`;
      }
    } else {
      planStatusDisplay.className = "plan-status-empty";
      const detoxPlaceholder = state.activeJourney === 'breath' 
        ? "No goal set for this date yet. Type above to outline your focus!" 
        : "E.g. Delete social media app today, 2 hours maximum screen limit, study offline...";
      planStatusDisplay.textContent = detoxPlaceholder;
    }
  }

  // Save Goal Button click listener
  saveTaskBtn.addEventListener('click', () => {
    const data = getActiveData();
    const goalText = dayTaskInput.value.trim();

    if (!data.monthlyPlan) {
      data.monthlyPlan = {};
    }
    
    if (goalText) {
      data.monthlyPlan[selectedDateStr] = goalText;
      showToast("Goal scheduled successfully! 🎯", "success");
    } else {
      delete data.monthlyPlan[selectedDateStr];
      showToast("Goal cleared.", "info");
    }

    saveState();
    loadPlannerDay();
    renderCalendar();
    renderTimelineOverview();
  });

  // Zero-Click Live Auto-Saving as you type
  dayTaskInput.addEventListener('input', () => {
    const data = getActiveData();
    const goalText = dayTaskInput.value; // Keep raw spacing while typing
    
    if (!data.monthlyPlan) {
      data.monthlyPlan = {};
    }
    
    if (goalText.trim()) {
      data.monthlyPlan[selectedDateStr] = goalText;
    } else {
      delete data.monthlyPlan[selectedDateStr];
    }

    // Save state in background
    saveState();
    
    // Update preview card in real-time
    if (goalText.trim()) {
      planStatusDisplay.className = "plan-status-active";
      const targetDate = parseLocalDate(selectedDateStr);
      const referenceToday = parseLocalDate(todayStr);
      
      if (selectedDateStr === todayStr) {
        planStatusDisplay.classList.add("plan-current");
        planStatusDisplay.innerHTML = `<strong>Today's Focus:</strong> ${goalText}`;
      } else if (targetDate < referenceToday) {
        planStatusDisplay.classList.add("plan-past");
        planStatusDisplay.innerHTML = `<strong>Past Goal Logged:</strong> ${goalText}`;
      } else {
        planStatusDisplay.classList.add("plan-future");
        planStatusDisplay.innerHTML = `<strong>Upcoming Target:</strong> ${goalText}`;
      }
    } else {
      planStatusDisplay.className = "plan-status-empty";
      const detoxPlaceholder = state.activeJourney === 'breath' 
        ? "No goal set for this date yet. Type above to outline your focus!" 
        : "E.g. Delete social media app today, 2 hours maximum screen limit, study offline...";
      planStatusDisplay.textContent = detoxPlaceholder;
    }
    
    // Real-time calendar dot and timeline updates
    renderCalendar();
    renderTimelineOverview();
  });

  // --------------------------------------------------------------------------
  // 9. Timeline Chronological List
  // --------------------------------------------------------------------------
  function renderTimelineOverview() {
    const data = getActiveData();
    monthlyTimeline.innerHTML = '';
    
    const monthPlans = [];
    if (data.monthlyPlan) {
      Object.keys(data.monthlyPlan).forEach(dateStr => {
        const date = parseLocalDate(dateStr);
        if (date.getFullYear() === calendarYear && date.getMonth() === calendarMonth) {
          monthPlans.push({
            dateStr,
            text: data.monthlyPlan[dateStr],
            dateObj: date
          });
        }
      });
    }

    timelineCountBadge.textContent = `${monthPlans.length} Goals Active`;

    if (monthPlans.length === 0) {
      const advice = state.activeJourney === 'breath' 
        ? "No plans set for this month. Click any day in the calendar to start scheduling daily goals!"
        : "Set offline goals! Select calendar cells to write digital detox aims like reading, social limits, or walking.";
      monthlyTimeline.innerHTML = `
        <div class="timeline-empty-state">
          <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          <p>${advice}</p>
        </div>
      `;
      return;
    }

    monthPlans.sort((a, b) => a.dateStr.localeCompare(b.dateStr));

    monthPlans.forEach(plan => {
      const item = document.createElement('div');
      item.className = 'timeline-item';
      
      const referenceToday = parseLocalDate(todayStr);

      if (plan.dateStr === todayStr) {
        item.classList.add('timeline-current');
      } else if (plan.dateObj < referenceToday) {
        item.classList.add('timeline-past');
      } else {
        item.classList.add('timeline-future');
      }

      const dayLabel = plan.dateObj.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric'
      });

      const dateDisplay = plan.dateStr === todayStr ? 'Today' : dayLabel;

      item.innerHTML = `
        <div class="timeline-date">${dateDisplay}</div>
        <div class="timeline-text">${plan.text}</div>
        <button class="timeline-btn-delete" title="Delete goal">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
          </svg>
        </button>
      `;

      item.querySelector('.timeline-btn-delete').addEventListener('click', (e) => {
        e.stopPropagation();
        
        if (confirm(`Remove planned goal for ${formatReadableDate(plan.dateStr)}?`)) {
          delete data.monthlyPlan[plan.dateStr];
          saveState();
          
          if (selectedDateStr === plan.dateStr) {
            loadPlannerDay();
          }
          
          renderCalendar();
          renderTimelineOverview();
          showToast("Timeline modified.", "info");
        }
      });

      item.addEventListener('click', () => {
        selectedDateStr = plan.dateStr;
        renderCalendar();
        loadPlannerDay();
        document.getElementById('planner-section').scrollIntoView({ behavior: 'smooth' });
      });

      monthlyTimeline.appendChild(item);
    });
  }

  // --------------------------------------------------------------------------
  // 10. Segmented Tab Switcher Logic
  // --------------------------------------------------------------------------
  function setJourney(journeyType) {
    if (state.activeJourney === journeyType) return;
    
    state.activeJourney = journeyType;

    // Shift styling flags
    if (journeyType === 'digital') {
      document.body.classList.add('digital-detox-mode');
      journeyBtnDigital.classList.add('active');
      journeyBtnBreath.classList.remove('active');
      showToast("Digital Detox tracker loaded! 📱", "info");
    } else {
      document.body.classList.remove('digital-detox-mode');
      journeyBtnBreath.classList.add('active');
      journeyBtnDigital.classList.remove('active');
      showToast("Take Breath tracker loaded! 🎯", "info");
    }

    // Save journey active setting
    saveState();

    // Complete Re-render
    updateDashboard();
    renderCalendar();
    loadPlannerDay();
    renderTimelineOverview();
  }

  journeyBtnBreath.addEventListener('click', () => setJourney('breath'));
  journeyBtnDigital.addEventListener('click', () => setJourney('digital'));

  // --------------------------------------------------------------------------
  // 11. Toast Emitters
  // --------------------------------------------------------------------------
  function showToast(message, type = "info") {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let icon = `
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
      </svg>
    `;
    
    if (type === "success") {
      icon = `
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      `;
    } else if (type === "gold") {
      icon = `
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.45 1-1 1H4v2h16v-2h-5c-.55 0-1-.45-1-1v-2.34M12 2a7 7 0 0 1 7 7c0 2.22-1.03 4.2-2.65 5.5H7.65C6.03 13.2 5 11.22 5 9a7 7 0 0 1 7-7z"/>
        </svg>
      `;
    }

    toast.innerHTML = `
      <span class="toast-icon">${icon}</span>
      <span class="toast-message">${message}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('removing');
      toast.addEventListener('animationend', () => {
        toast.remove();
      });
    }, 3500);
  }

  // --------------------------------------------------------------------------
  // 12. Confetti Particle Physics Canvas Engine
  // --------------------------------------------------------------------------
  const canvas = document.getElementById('confetti-canvas');
  const ctx = canvas.getContext('2d');
  
  let particles = [];
  let isAnimating = false;

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  class ConfettiParticle {
    constructor(startX, startY) {
      this.x = startX;
      this.y = startY;
      this.radius = Math.random() * 5 + 4;
      
      // Dynamic colors depending on journey
      this.colors = state.activeJourney === 'breath'
        ? ['#6366f1', '#10b981', '#fbbf24', '#3b82f6', '#f97316', '#c084fc']
        : ['#06b6d4', '#10b981', '#fbbf24', '#3b82f6', '#0284c7', '#c084fc'];
        
      this.color = this.colors[Math.floor(Math.random() * this.colors.length)];
      
      this.vx = (Math.random() - 0.5) * 16;
      this.vy = -Math.random() * 18 - 4;
      this.gravity = 0.38;
      this.drag = 0.985;
      
      this.rotation = Math.random() * 360;
      this.rotationSpeed = (Math.random() - 0.5) * 12;
      this.opacity = 1;
    }

    update() {
      this.vx *= this.drag;
      this.vy *= this.drag;
      this.vy += this.gravity;
      this.x += this.vx;
      this.y += this.vy;
      this.rotation += this.rotationSpeed;
      this.opacity -= 0.012; 
    }

    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate((this.rotation * Math.PI) / 180);
      ctx.globalAlpha = Math.max(0, this.opacity);
      ctx.fillStyle = this.color;
      
      if (this.radius > 6) {
        ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function launchConfetti(originX, originY) {
    const count = 180;
    for (let i = 0; i < count; i++) {
      particles.push(new ConfettiParticle(originX, originY));
    }
    
    if (!isAnimating) {
      isAnimating = true;
      animateParticles();
    }
  }

  function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter(p => p.opacity > 0);

    particles.forEach(p => {
      p.update();
      p.draw();
    });

    if (particles.length > 0) {
      requestAnimationFrame(animateParticles);
    } else {
      isAnimating = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  // --------------------------------------------------------------------------
  // 13. Main Checkin Action Click Trigger
  // --------------------------------------------------------------------------
  markSuccessBtn.addEventListener('click', (e) => {
    const data = getActiveData();

    if (!data.successDays) {
      data.successDays = [];
    }

    if (data.successDays.includes(todayStr)) {
      showToast("Today is already logged as successful!", "info");
      return;
    }

    // Log checkin
    data.successDays.push(todayStr);
    data.lastCheckin = todayStr;
    
    // Streaks
    const { currentStreak } = calculateStreaks();
    
    // DB sync
    saveState();
    
    // Dashboard rendering
    updateDashboard();
    renderCalendar();
    
    // Particle coordinates
    const rect = markSuccessBtn.getBoundingClientRect();
    const btnCenterX = rect.left + rect.width / 2;
    const btnCenterY = rect.top + rect.height / 2;
    
    launchConfetti(btnCenterX, btnCenterY);

    const checkinNoun = state.activeJourney === 'breath' ? 'mind clean day' : 'digital screen detox';

    if (currentStreak > 0 && currentStreak % 7 === 0) {
      showToast(`Sensational streak! 🔥 You logged ${currentStreak} consecutive clean days!`, "gold");
    } else {
      showToast(`Fantastic! Logged your ${checkinNoun}. Willpower rising! 🚀`, "success");
    }
  });

  // Report Relapse (Reset Streak) click listener
  relapseBtn.addEventListener('click', () => {
    const data = getActiveData();
    const journeyTitle = state.activeJourney === 'breath' ? 'Take Breath' : 'Digital Detox';
    
    const confirmMessage = `⚠️ REPORT RELAPSE ⚠️\n\n` + 
                           `Are you sure you want to reset your active streak for the "${journeyTitle}" journey?\n\n` +
                           `• This will reset your current consecutive streak to 0.\n` +
                           `• Your next successful check-in will start your new streak at 1.\n` +
                           `• All past successful days in your calendar will remain saved in history.\n\n` +
                           `Confirm to proceed:`;
                           
    if (confirm(confirmMessage)) {
      // 1. Record today as the relapse boundary date
      data.lastRelapseDate = todayStr;
      
      // 2. Remove today from successful days if they already logged it as clean today
      if (data.successDays && data.successDays.includes(todayStr)) {
        data.successDays = data.successDays.filter(d => d !== todayStr);
      }
      
      // 3. Save to database
      saveState();
      
      // 4. Update UI
      updateDashboard();
      renderCalendar();
      
      showToast("Streak reset. Take a breath and start fresh today! 🌱", "info");
    }
  });

  // Calendar Header Navigation buttons
  prevMonthBtn.addEventListener('click', () => {
    calendarMonth--;
    if (calendarMonth < 0) {
      calendarMonth = 11;
      calendarYear--;
    }
    renderCalendar();
    renderTimelineOverview();
  });

  nextMonthBtn.addEventListener('click', () => {
    calendarMonth++;
    if (calendarMonth > 11) {
      calendarMonth = 0;
      calendarYear++;
    }
    renderCalendar();
    renderTimelineOverview();
  });

  todayBtn.addEventListener('click', () => {
    calendarYear = realToday.getFullYear();
    calendarMonth = realToday.getMonth();
    selectedDateStr = todayStr;
    renderCalendar();
    renderTimelineOverview();
    loadPlannerDay();
  });

  // --------------------------------------------------------------------------
  // 14. Theme Toggle logic
  // --------------------------------------------------------------------------
  function initTheme() {
    const savedTheme = localStorage.getItem('take_breath_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  themeToggle.addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('take_breath_theme', newTheme);
    showToast(`Theme switched to ${newTheme === 'dark' ? 'Midnight Dark' : 'Soft Light'} mode.`, "info");
  });

  // --------------------------------------------------------------------------
  // 15. Initializer Bootstrapper
  // --------------------------------------------------------------------------
  async function initializeApp() {
    initTheme();
    await loadState(); // Wait for hybrid storage engine load
    updateDashboard();
    renderCalendar();
    loadPlannerDay();
    renderTimelineOverview();

    setTimeout(() => {
      loadingOverlay.classList.add('fade-out');
      loadingOverlay.addEventListener('transitionend', () => {
        loadingOverlay.remove();
      });
    }, 600);
  }

  initializeApp();
});
