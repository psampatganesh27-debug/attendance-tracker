// --- AUTHENTICATION LOGIC ---
let isRegisterMode = false;

function toggleAuthMode() {
  isRegisterMode = !isRegisterMode;
  const targetContainer = document.getElementById("target-pct-container");
  const mainBtn = document.getElementById("btn-main-auth");
  const toggleText = document.getElementById("auth-toggle-text");

  if (isRegisterMode) {
    targetContainer.style.display = "block";
    mainBtn.textContent = "Create Account";
    toggleText.innerHTML =
      'Already have an account? <a href="#" onclick="toggleAuthMode(); return false;">Log In</a>';
  } else {
    targetContainer.style.display = "none";
    mainBtn.textContent = "Log In";
    toggleText.innerHTML =
      'New here? <a href="#" onclick="toggleAuthMode(); return false;">Create an account</a>';
  }
}

function submitAuth() {
  if (isRegisterMode) {
    handleAuth("register");
  } else {
    handleAuth("login");
  }
}

// --- MOBILE SLIDE-OVER DRAWER LOGIC (<= 950px) ---
function toggleMobileSidebar() {
  const sidebar = document.getElementById("setup-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const details = document.querySelector(".sidebar-collapsible");
  if (!sidebar || !backdrop) return;

  const isOpen = sidebar.classList.toggle("mobile-open");
  backdrop.classList.toggle("active", isOpen);
  document.body.style.overflow = isOpen ? "hidden" : "";

  if (isOpen && details) {
    details.setAttribute("open", "");
  }
}

function closeMobileSidebar() {
  const sidebar = document.getElementById("setup-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (sidebar) sidebar.classList.remove("mobile-open");
  if (backdrop) backdrop.classList.remove("active");
  document.body.style.overflow = "";
}

window.addEventListener("resize", () => {
  if (window.innerWidth > 950) {
    closeMobileSidebar();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeMobileSidebar();
  }
});

async function checkAuthStatus() {
  try {
    const res = await fetch("/api/auth/me");
    if (res.ok) {
      const data = await res.json();
      closeMobileSidebar();
      document.getElementById("auth-container").style.display = "none";
      document.getElementById("app-container").style.display = "block";
      document.getElementById("user-greeting").textContent =
        `👤 ${data.username}`;

      setTargetBadge(data.target_percentage ?? 80);

      fetchDashboard();
      fetchTodayClasses();
      populateSubjectDropdowns();
    } else {
      closeMobileSidebar();
      document.getElementById("auth-container").style.display = "flex";
      document.getElementById("app-container").style.display = "none";
    }
  } catch (e) {
    console.error("Auth check failed", e);
    closeMobileSidebar();
    document.getElementById("auth-container").style.display = "flex";
    document.getElementById("app-container").style.display = "none";
  }
}

let deferredPrompt = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;

  const installBox = document.getElementById("install-app-box");
  if (installBox) {
    installBox.style.display = "block";
  }
});

async function installPWA() {
  if (!deferredPrompt) return;

  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;

  deferredPrompt = null;
  const installBox = document.getElementById("install-app-box");
  if (installBox) {
    installBox.style.display = "none";
  }

  if (outcome === "accepted") {
    showToast("CampusTrack installed!", "success");
  }
}

window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  const installBox = document.getElementById("install-app-box");
  if (installBox) {
    installBox.style.display = "none";
  }
});

async function handleAuth(action) {
  const username = document.getElementById("auth-username").value.trim();
  const pin = document.getElementById("auth-pin").value.trim();
  const targetInput = document.getElementById("auth-target");
  const target_percentage = targetInput
    ? parseFloat(targetInput.value) || 80.0
    : 80.0;

  if (!username || !pin)
    return showToast("Enter both username and PIN", "error");
  if (!/^\d{4}$/.test(pin))
    return showToast("PIN must be exactly 4 digits", "error");

  const payload = { username, pin };
  if (action === "register") {
    payload.target_percentage = target_percentage;
  }

  try {
    const res = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (res.ok) {
      showToast(data.message, "success");
      checkAuthStatus();
    } else {
      showToast(data.error || "Authentication failed", "error");
    }
  } catch (err) {
    showToast("Network error during authentication", "error");
  }
}

async function logout() {
  try {
    await fetch("/api/auth/logout", { method: "POST" });

    // 1. Clear credentials
    document.getElementById("auth-username").value = "";
    document.getElementById("auth-pin").value = "";

    // 2. Erase Ghost Data & reset to skeletons
    document.getElementById("today-classes-list").innerHTML =
      '<div class="loading-skeleton"></div>';
    document.getElementById("subject-cards-list").innerHTML =
      '<div class="loading-skeleton"></div>';
    document.getElementById("history-list").innerHTML = "";
    document.getElementById("user-greeting").textContent = "";

    showToast("Logged out successfully", "info");
    checkAuthStatus();
  } catch (e) {
    showToast("Failed to logout cleanly", "error");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  checkAuthStatus();

  const pourFill = document.getElementById("pour-scroll-fill");
  if (pourFill) {
    window.addEventListener(
      "scroll",
      () => {
        const docHeight =
          document.documentElement.scrollHeight - window.innerHeight;
        const pct =
          docHeight > 0
            ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100))
            : 0;
        pourFill.style.width = `${pct}%`;
      },
      { passive: true },
    );
  }

  const extraDateInput = document.getElementById("extra-class-date");
  if (extraDateInput) {
    extraDateInput.value = new Date().toISOString().split("T")[0];
  }

  // Handle Add Subject Form
  document
    .getElementById("add-subject-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("subject-name").value;
      const res = await fetch("/api/setup/subject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        document.getElementById("subject-name").value = "";
        showToast("Subject added successfully!", "success");
        fetchDashboard();
        populateSubjectDropdowns();
      } else {
        const err = await res.json();
        showToast(err.error || "Failed to add subject", "error");
      }
    });

  // Handle Add Holiday Range Form
  document
    .getElementById("add-holiday-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const start_date = document.getElementById("holiday-start").value;
      const end_date =
        document.getElementById("holiday-end").value || start_date;
      const description = document.getElementById("holiday-desc").value;

      const res = await fetch("/api/setup/holiday", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start_date, end_date, description }),
      });

      if (res.ok) {
        showToast("Holiday range added successfully", "success");
        document.getElementById("holiday-start").value = "";
        document.getElementById("holiday-end").value = "";
        document.getElementById("holiday-desc").value = "";
      } else {
        const err = await res.json();
        showToast(err.error || "Failed to add holiday", "error");
      }
    });

  // Handle Schedule Mapping Form
  document
    .getElementById("add-schedule-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const subject_id = parseInt(
        document.getElementById("sched-subject-id").value,
      );
      const day_of_week = parseInt(document.getElementById("sched-day").value);
      const count = parseInt(document.getElementById("sched-count").value) || 1;

      if (!subject_id) {
        showToast("Please select a valid subject", "error");
        return;
      }

      const scheduleData = [];
      for (let i = 0; i < count; i++) {
        scheduleData.push({ subject_id, day_of_week });
      }

      const res = await fetch("/api/setup/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scheduleData),
      });

      if (res.ok) {
        showToast(
          `Mapped ${count} class(es) for this day successfully!`,
          "success",
        );
        document.getElementById("sched-count").value = 1;
      } else {
        const err = await res.json();
        showToast(err.error || "Failed to map schedule", "error");
      }
    });

  // Handle Generate Semester Form
  document
    .getElementById("generate-semester-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const start_date = document.getElementById("start-date").value;
      const end_date = document.getElementById("end-date").value;

      const res = await fetch("/api/generate-semester", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start_date, end_date }),
      });

      const data = await res.json();
      if (res.ok) {
        showToast(data.message, "info");
        fetchTodayClasses();
        fetchDashboard();
      } else {
        showToast(data.error || "Failed to generate semester logs", "error");
      }
    });

  // Handle Add Extra Class Form
  document
    .getElementById("add-extra-class-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const submitBtn = form.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;

      const subject_id = parseInt(
        document.getElementById("extra-subject-id").value,
      );
      const class_date = document.getElementById("extra-class-date").value;
      const status = document.getElementById("extra-class-status").value;

      if (!subject_id) {
        showToast("Select a subject for the extra class", "error");
        return;
      }

      submitBtn.disabled = true;

      try {
        const res = await fetch("/api/attendance/extra", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject_id, class_date, status }),
        });

        if (res.ok) {
          submitBtn.classList.add("is-saved");
          submitBtn.textContent = "✓ Added";
          showToast("Extra class added!", "success");
          fetchTodayClasses();
          fetchDashboard();

          setTimeout(() => {
            submitBtn.classList.remove("is-saved");
            submitBtn.textContent = originalText;
            submitBtn.disabled = false;
          }, 1500);
        } else {
          const err = await res.json();
          showToast(err.error || "Failed to add extra class", "error");
          submitBtn.disabled = false;
        }
      } catch (error) {
        console.error(error);
        showToast("Network error while adding extra class", "error");
        submitBtn.disabled = false;
      }
    });

  // Handle Reset Database Button
  document
    .getElementById("btn-reset-db")
    .addEventListener("click", async () => {
      const confirmReset = confirm(
        "Are you sure? This will permanently wipe all subjects, schedules, and attendance logs!",
      );
      if (!confirmReset) return;

      const res = await fetch("/api/setup/reset-database", { method: "POST" });
      if (res.ok) {
        showToast("Database completely reset", "info");
        fetchTodayClasses();
        fetchDashboard();
        populateSubjectDropdowns();
      } else {
        showToast("Failed to reset database", "error");
      }
    });

  // Handle Delete Account Button
  const btnDeleteAccount = document.getElementById("btn-delete-account");
  if (btnDeleteAccount) {
    btnDeleteAccount.addEventListener("click", async () => {
      const confirmDelete = confirm(
        "CRITICAL WARNING: This will permanently delete your account and ALL your data. This cannot be undone. Proceed?",
      );
      if (!confirmDelete) return;

      const res = await fetch("/api/auth/delete-account", { method: "POST" });
      if (res.ok) {
        showToast("Account deleted forever.", "info");
        checkAuthStatus();
      } else {
        showToast("Failed to delete account", "error");
      }
    });
  }
});

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3000);
}

async function populateSubjectDropdowns() {
  try {
    const res = await fetch("/api/dashboard");
    if (res.status === 401) return checkAuthStatus();
    const subjects = await res.json();

    let optionsHTML = '<option value="">-- Choose a Subject --</option>';
    subjects.forEach((sub) => {
      optionsHTML += `<option value="${sub.subject_id}">${sub.subject_name}</option>`;
    });

    const schedSelect = document.getElementById("sched-subject-id");
    if (schedSelect) schedSelect.innerHTML = optionsHTML;

    const extraSelect = document.getElementById("extra-subject-id");
    if (extraSelect) extraSelect.innerHTML = optionsHTML;

    const historySelect = document.getElementById("history-subject-id");
    if (historySelect) historySelect.innerHTML = optionsHTML;

    document.querySelectorAll(".subject-dropdown").forEach((select) => {
      select.innerHTML = optionsHTML;
    });
  } catch (error) {
    console.error("Error populating dropdowns:", error);
  }
}

async function fetchDashboard() {
  const res = await fetch("/api/dashboard");
  if (res.status === 401) return checkAuthStatus();
  const data = await res.json();
  const container = document.getElementById("subject-cards-list");
  container.innerHTML = "";

  if (data.length === 0) {
    container.innerHTML =
      '<p class="empty-state">Add subjects and generate your semester to see stats.</p>';
    return;
  }

  data.forEach((sub) => {
    const hasNoClasses = sub.status === "NO_CLASSES" || sub.conducted === 0;
    const displayPct = hasNoClasses ? "—" : `${sub.percentage}%`;

    let displayMessage = sub.message;
    if (hasNoClasses) {
      displayMessage =
        (sub.total_semester || 0) === 0
          ? "No classes scheduled yet"
          : "No classes conducted yet";
    }

    const card = document.createElement("div");
    card.className = `card ${sub.status}`;
    card.innerHTML = `
      <h4>${sub.subject_name}</h4>
      <div class="pct">${displayPct}</div>
      <p style="margin-bottom: 4px;"><strong>Conducted:</strong> ${sub.attended} / ${sub.conducted}</p>
      <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;"><strong>Total Scheduled:</strong> ${sub.total_semester || 0}</p>
      <div class="message">${displayMessage}</div>
    `;
    container.appendChild(card);
  });
}

function renderStatusButton(
  logId,
  status,
  label,
  className,
  currentStatus,
  mode,
) {
  const isActive = currentStatus === status;
  const handler =
    mode === "history"
      ? `updateHistoryStatus(${logId}, '${status}', this)`
      : `handleMarkAttendance(${logId}, '${status}', this)`;

  return `
    <button type="button"
            class="${className} ${isActive ? "active" : ""}"
            data-status="${status}"
            data-current-status="${currentStatus}"
            aria-pressed="${isActive}"
            onclick="${handler}">
      <span class="status-check" aria-hidden="true">✓</span>
      <span class="status-label">${label}</span>
    </button>
  `;
}

function syncStatusGroup(parentDiv, logId, newStatus, mode) {
  const statusText = parentDiv.closest(".card")?.querySelector(".status-value");
  if (statusText) {
    statusText.textContent = newStatus;
  }

  parentDiv.querySelectorAll("button[data-status]").forEach((btn) => {
    const btnStatus = btn.dataset.status;
    const isActive = btnStatus === newStatus;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
    btn.dataset.currentStatus = newStatus;
    btn.setAttribute(
      "onclick",
      mode === "history"
        ? `updateHistoryStatus(${logId}, '${btnStatus}', this)`
        : `handleMarkAttendance(${logId}, '${btnStatus}', this)`,
    );
  });
}

async function fetchTodayClasses() {
  const res = await fetch("/api/today");
  if (res.status === 401) return checkAuthStatus();
  const data = await res.json();
  const container = document.getElementById("today-classes-list");
  container.innerHTML = "";

  if (data.length === 0) {
    container.innerHTML =
      '<p class="empty-state">No classes scheduled for today. Enjoy your day! 🎉</p>';
    return;
  }

  const subjectCounts = {};
  data.forEach((cls) => {
    subjectCounts[cls.subject_name] =
      (subjectCounts[cls.subject_name] || 0) + 1;
    const classNumber = subjectCounts[cls.subject_name];

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <h4>${cls.subject_name} ${classNumber > 1 ? `(Session ${classNumber})` : ""}</h4>
      <p>Status: <strong class="status-value">${cls.status}</strong></p>
      <div class="status-btns">
        ${renderStatusButton(cls.log_id, "PRESENT", "Present", "btn-present", cls.status, "today")}
        ${renderStatusButton(cls.log_id, "ABSENT", "Absent", "btn-absent", cls.status, "today")}
        ${renderStatusButton(cls.log_id, "CANCELLED", "Cancel", "btn-cancel", cls.status, "today")}
      </div>
    `;
    container.appendChild(card);
  });
}

async function handleMarkAttendance(logId, newStatus, buttonElement) {
  const currentStatus = buttonElement.dataset.currentStatus;
  if (currentStatus === newStatus) return;

  const parentDiv = buttonElement.parentElement;
  const previousHtml = parentDiv.innerHTML;
  parentDiv.querySelectorAll("button").forEach((btn) => {
    btn.disabled = true;
  });
  syncStatusGroup(parentDiv, logId, newStatus, "today");

  try {
    const res = await fetch(`/api/attendance/${logId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });

    if (!res.ok) {
      throw new Error("Server rejected update");
    }

    showToast(`Saved as ${newStatus}`, "success");

    parentDiv.querySelectorAll("button").forEach((btn) => {
      btn.disabled = false;
    });
    fetchDashboard();
  } catch (error) {
    console.error(error);
    parentDiv.innerHTML = previousHtml;
    const statusText = parentDiv
      .closest(".card")
      ?.querySelector(".status-value");
    if (statusText) statusText.textContent = currentStatus;
    showToast("Network error. Reverting status.", "error");
    fetchTodayClasses();
  }
}

async function loadHistory() {
  const subjectId = document.getElementById("history-subject-id").value;
  const container = document.getElementById("history-list");

  if (!subjectId) {
    container.innerHTML =
      '<p class="empty-state">Select a subject above to view past classes.</p>';
    return;
  }

  container.innerHTML = '<p class="empty-state">Loading past records...</p>';

  try {
    const response = await fetch(`/api/history/${subjectId}`);
    const logs = await response.json();

    if (logs.length === 0) {
      container.innerHTML =
        '<p class="empty-state">No past classes found for this subject.</p>';
      return;
    }

    let html =
      '<div style="display: flex; flex-direction: column; gap: 10px;">';
    logs.forEach((log) => {
      html += `
        <div class="card" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 15px; padding: 15px; margin-bottom: 0;">
          <div><strong>${log.class_date}</strong> &rarr; <strong class="status-value">${log.status}</strong></div>
          <div class="status-btns" style="display: flex; gap: 8px; margin-top: 0;">
            ${renderStatusButton(log.log_id, "PRESENT", "Present", "btn-present", log.status, "history")}
            ${renderStatusButton(log.log_id, "ABSENT", "Absent", "btn-absent", log.status, "history")}
            ${renderStatusButton(log.log_id, "CANCELLED", "Cancel", "btn-cancel", log.status, "history")}
          </div>
        </div>
      `;
    });
    html += "</div>";
    container.innerHTML = html;
  } catch (error) {
    console.error("Error loading history:", error);
    container.innerHTML =
      '<p class="empty-state" style="color: var(--danger-color);">Failed to load history.</p>';
  }
}

async function updateHistoryStatus(logId, newStatus, buttonElement) {
  const currentStatus = buttonElement.dataset.currentStatus;
  if (currentStatus === newStatus) {
    showToast(`Already marked as ${newStatus}`, "info");
    return;
  }

  const parentDiv = buttonElement.parentElement;
  const previousHtml = parentDiv.innerHTML;
  parentDiv.querySelectorAll("button").forEach((btn) => {
    btn.disabled = true;
  });
  syncStatusGroup(parentDiv, logId, newStatus, "history");

  try {
    const response = await fetch(`/api/attendance/${logId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });

    if (!response.ok) {
      throw new Error("Server rejected update");
    }

    showToast(`Record updated to ${newStatus}`, "success");

    // Right after the PATCH succeeds, before or after fetchDashboard()
    parentDiv.querySelectorAll("button").forEach((btn) => {
      btn.disabled = false;
    });
    fetchDashboard();
    fetchTodayClasses();
  } catch (error) {
    console.error("Error updating status:", error);
    parentDiv.innerHTML = previousHtml;
    const statusText = parentDiv
      .closest(".card")
      ?.querySelector(".status-value");
    if (statusText) statusText.textContent = currentStatus;
    showToast("Network error while updating.", "error");
  }
}

// Register PWA Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.log("ServiceWorker registration failed:", err);
    });
  });
}

let currentTargetPercentage = 80;

function setTargetBadge(target) {
  const parsed = Number(target);
  currentTargetPercentage = Number.isFinite(parsed) ? parsed : 80;
  const badge = document.getElementById("nav-target-badge");
  if (badge) {
    badge.textContent = `🎯 Target: ${currentTargetPercentage}%`;
  }
}

function openTargetEditor() {
  const badge = document.getElementById("nav-target-badge");
  const editor = document.getElementById("target-editor");
  const input = document.getElementById("target-input");
  if (!badge || !editor || !input) return;

  input.value = currentTargetPercentage;
  badge.style.display = "none";
  editor.style.display = "inline-flex";
  input.focus();
  input.select();
}

function closeTargetEditor() {
  const badge = document.getElementById("nav-target-badge");
  const editor = document.getElementById("target-editor");
  if (editor) editor.style.display = "none";
  if (badge) badge.style.display = "";
}

async function saveTargetPercentage(e) {
  e.preventDefault();
  const input = document.getElementById("target-input");
  const value = parseFloat(input.value);

  if (!Number.isFinite(value) || value < 10 || value > 100) {
    showToast("Target must be between 10% and 100%", "error");
    return;
  }

  try {
    const res = await fetch("/api/auth/target", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_percentage: value }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to update target", "error");
      return;
    }

    setTargetBadge(data.target_percentage ?? 80);
    closeTargetEditor();
    showToast(`Target updated to ${data.target_percentage}%`, "success");
    fetchDashboard();
  } catch (err) {
    console.error(err);
    showToast("Network error updating target", "error");
  }
}
