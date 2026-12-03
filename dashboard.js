(function() {
    "use strict";

    /* ========================================================================
       1. DOM Element References & Application State
       ======================================================================== */
    const appShell = document.getElementById("appShell");
    const sidebarToggleBtn = document.getElementById("sidebarToggleBtn");
    const mobileCloseBtn = document.getElementById("mobileCloseBtn");
    const sidebarBackdrop = document.getElementById("sidebarBackdrop");
    const themeToggleBtn = document.getElementById("themeToggleBtn");

    const notifToggleBtn = document.getElementById("notifToggleBtn");
    const notifDropdown = document.getElementById("notifDropdown");
    const markReadBtn = document.getElementById("markReadBtn");
    const notifDot = document.getElementById("notifDot");

    const profileToggleBtn = document.getElementById("profileToggleBtn");
    const profileDropdown = document.getElementById("profileDropdown");

    const globalSearchInput = document.getElementById("globalSearchInput");
    const tableSearchInput = document.getElementById("tableSearchInput");
    const statusFilterGroup = document.getElementById("statusFilterGroup");
    const ordersTableBody = document.getElementById("ordersTableBody");
    const exportCsvBtn = document.getElementById("exportCsvBtn");
    const newReportBtn = document.getElementById("newReportBtn");
    const toastBanner = document.getElementById("toastBanner");

    const canvas = document.getElementById("revenueChart");
    const chartContainer = document.getElementById("chartContainer");
    const chartTooltip = document.getElementById("chartTooltip");
    const chartTabs = document.querySelectorAll(".chart-tab");

    const state = {
        statusFilter: "all",
        searchQuery: "",
        chartRange: "12m",
        hoveredBarIndex: -1
    };

    /* ========================================================================
       2. Toast Helper
       ======================================================================== */
    let toastTimeout;
    function showToast(message) {
        toastBanner.textContent = message;
        toastBanner.classList.add("is-visible");
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toastBanner.classList.remove("is-visible");
        }, 2800);
    }

    /* ========================================================================
       3. Theme Switcher with localStorage & System Preference Support
       ======================================================================== */
    function setTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        try {
            localStorage.setItem("Vanilla-admin-theme", theme);
        } catch (e) {
            // Ignore storage quota / private mode errors
        }
        drawAnalyticsChart();
    }

    themeToggleBtn.addEventListener("click", () => {
        const currentTheme = document.documentElement.getAttribute("data-theme");
        const nextTheme = currentTheme === "dark" ? "light" : "dark";
        setTheme(nextTheme);
        showToast(`Switched to ${nextTheme.charAt(0).toUpperCase() + nextTheme.slice(1)} Mode`);
    });

    // Listen for OS theme changes if user hasn't explicitly overridden
    if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
            if (!localStorage.getItem("Vanilla-admin-theme")) {
                setTheme(e.matches ? "dark" : "light");
            }
        });
    }

    /* ========================================================================
       4. Sidebar Navigation & Responsive Drawer Logic
       ======================================================================== */
    function isMobileViewport() {
        return window.innerWidth < 992;
    }

    function closeMobileSidebar() {
        appShell.classList.remove("is-mobile-open");
        sidebarBackdrop.classList.remove("is-visible");
    }

    sidebarToggleBtn.addEventListener("click", () => {
        if (isMobileViewport()) {
            const opening = !appShell.classList.contains("is-mobile-open");
            appShell.classList.toggle("is-mobile-open", opening);
            sidebarBackdrop.classList.toggle("is-visible", opening);
        } else {
            appShell.classList.toggle("is-collapsed");
            // Redraw chart smoothly after sidebar width transition
            setTimeout(drawAnalyticsChart, 280);
        }
    });

    mobileCloseBtn.addEventListener("click", closeMobileSidebar);
    sidebarBackdrop.addEventListener("click", closeMobileSidebar);

    window.addEventListener("resize", () => {
        if (!isMobileViewport()) {
            closeMobileSidebar();
        }
        drawAnalyticsChart();
    });

    // Multilevel Accordion & Active Navigation Highlight Logic (Child Submenu Level)
    const sidebarNav = document.getElementById("sidebarNav");

    function closeAccordionItem(item) {
        item.classList.remove("is-open");
        const toggle = item.querySelector(":scope > [data-accordion-toggle]");
        if (toggle) toggle.setAttribute("aria-expanded", "false");
        // Also collapse any nested open accordions inside it
        item.querySelectorAll("[data-accordion-item].is-open").forEach((nested) => {
            nested.classList.remove("is-open");
            const nestedToggle = nested.querySelector(":scope > [data-accordion-toggle]");
            if (nestedToggle) nestedToggle.setAttribute("aria-expanded", "false");
        });
    }

    function updateActiveHierarchy(activeLink) {
        document.querySelectorAll(".nav-link").forEach((el) => el.classList.remove("is-active"));
        document.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("has-active-child"));

        activeLink.classList.add("is-active");

        // Collect all ancestor child/submenu accordion items of the selected leaf link
        const ancestorAccordions = new Set();
        let currentAccordion = activeLink.closest(".nav-item")?.parentElement?.closest("[data-accordion-item]");
        while (currentAccordion) {
            ancestorAccordions.add(currentAccordion);
            currentAccordion.classList.add("has-active-child");
            currentAccordion = currentAccordion.parentElement?.closest("[data-accordion-item]");
        }

        // Collapse unrelated open child accordions while keeping ancestor child accordions expanded
        document.querySelectorAll("[data-accordion-item].is-open").forEach((item) => {
            if (!ancestorAccordions.has(item)) {
                closeAccordionItem(item);
            }
        });

        ancestorAccordions.forEach((item) => {
            item.classList.add("is-open");
            const toggle = item.querySelector(":scope > [data-accordion-toggle]");
            if (toggle) toggle.setAttribute("aria-expanded", "true");
        });

        const trail = [];
        const activeLabel = activeLink.querySelector(".nav-label")?.textContent.trim();
        if (activeLabel) trail.unshift(activeLabel);

        // Build the breadcrumb trail from ancestor child submenu groups
        let parentAccordion = activeLink.closest(".nav-item")?.parentElement?.closest("[data-accordion-item]");
        while (parentAccordion) {
            const toggle = parentAccordion.querySelector(":scope > [data-accordion-toggle]");
            if (toggle) {
                const parentLabel = toggle.querySelector(".nav-label")?.textContent.trim();
                if (parentLabel) trail.unshift(parentLabel);
            }
            parentAccordion = parentAccordion.parentElement?.closest("[data-accordion-item]");
        }

        // Prepend the top-level section container label (e.g., Overview, Management, System)
        const groupLabel = activeLink.closest("[data-nav-group]")?.querySelector(".nav-group-label")?.textContent.trim();
        if (groupLabel) trail.unshift(groupLabel);

        const breadcrumbEl = document.getElementById("pageBreadcrumb");
        if (breadcrumbEl && trail.length) {
            breadcrumbEl.innerHTML = trail
                .map((segment, idx) => {
                    const isLast = idx === trail.length - 1;
                    return `<span class="breadcrumb-item${isLast ? " is-current" : ""}">${segment}</span>${isLast ? "" : '<span class="breadcrumb-sep">/</span>'
                        }`;
                })
                .join("");
        }
    }

    sidebarNav.addEventListener("click", (e) => {
        const accordionToggle = e.target.closest("[data-accordion-toggle]");
        if (accordionToggle) {
            e.preventDefault();

            // If sidebar is collapsed on desktop, expand it so the user can interact with nested submenus
            if (!isMobileViewport() && appShell.classList.contains("is-collapsed")) {
                appShell.classList.remove("is-collapsed");
                setTimeout(drawAnalyticsChart, 280);
            }

            const currentItem = accordionToggle.closest("[data-accordion-item]");
            const isCurrentlyOpen = currentItem.classList.contains("is-open");

            // Accordion behavior at child/submenu level: close sibling items at the same level
            const siblingList = currentItem.parentElement;
            if (siblingList) {
                siblingList.querySelectorAll(":scope > [data-accordion-item].is-open").forEach((sibling) => {
                    if (sibling !== currentItem) {
                        closeAccordionItem(sibling);
                    }
                });
            }

            if (isCurrentlyOpen) {
                closeAccordionItem(currentItem);
            } else {
                currentItem.classList.add("is-open");
                accordionToggle.setAttribute("aria-expanded", "true");
            }
            return;
        }

        const navLink = e.target.closest(".nav-link[data-nav]");
        if (navLink) {
            e.preventDefault();
            updateActiveHierarchy(navLink);

            const sectionName = navLink.getAttribute("data-nav");
            document.getElementById("pageTitle").textContent =
                sectionName === "Dashboard" ? "Dashboard Overview" : sectionName;
            showToast(`Navigated to ${sectionName}`);

            if (isMobileViewport()) {
                closeMobileSidebar();
            }
        }
    });

    /* ========================================================================
       5. Topbar Dropdown Menus (Notifications & User Profile)
       ======================================================================== */
    function closeAllDropdowns() {
        notifDropdown.classList.remove("is-open");
        notifToggleBtn.setAttribute("aria-expanded", "false");
        profileDropdown.classList.remove("is-open");
        profileToggleBtn.setAttribute("aria-expanded", "false");
    }

    notifToggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = !notifDropdown.classList.contains("is-open");
        closeAllDropdowns();
        if (willOpen) {
            notifDropdown.classList.add("is-open");
            notifToggleBtn.setAttribute("aria-expanded", "true");
        }
    });

    profileToggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = !profileDropdown.classList.contains("is-open");
        closeAllDropdowns();
        if (willOpen) {
            profileDropdown.classList.add("is-open");
            profileToggleBtn.setAttribute("aria-expanded", "true");
        }
    });

    markReadBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        document.querySelectorAll(".notif-item.is-unread").forEach((item) => {
            item.classList.remove("is-unread");
        });
        notifDot.style.display = "none";
        showToast("All notifications marked as read");
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest(".dropdown-wrapper")) {
            closeAllDropdowns();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeAllDropdowns();
            closeMobileSidebar();
        }
        if (e.key === "/" && document.activeElement.tagName !== "INPUT") {
            e.preventDefault();
            globalSearchInput.focus();
        }
    });

    /* ========================================================================
       6. Orders Data Table (Filtering, Search & CSV Export)
       ======================================================================== */
    const ordersData = [
        { id: "#ORD-8921", customer: "Sophia Chen", email: "sophia@acme.io", initials: "SC", product: "Enterprise Annual", date: "Nov 28, 2026", status: "completed", amount: 2450.00 },
        { id: "#ORD-8920", customer: "Liam O'Connor", email: "liam@cloudscale.dev", initials: "LO", product: "Pro Team (10 Seats)", date: "Nov 28, 2026", status: "completed", amount: 890.00 },
        { id: "#ORD-8919", customer: "Amara Patel", email: "amara@finpulse.com", initials: "AP", product: "Growth Monthly", date: "Nov 27, 2026", status: "pending", amount: 299.00 },
        { id: "#ORD-8918", customer: "Daniel Kim", email: "dkim@studio9.co", initials: "DK", product: "Starter Plan", date: "Nov 27, 2026", status: "completed", amount: 79.00 },
        { id: "#ORD-8917", customer: "Marcus King", email: "m.king@northstar.org", initials: "MK", product: "Pro Team (5 Seats)", date: "Nov 26, 2026", status: "cancelled", amount: 450.00 },
        { id: "#ORD-8916", customer: "Elena Rostova", email: "elena@vectordesign.io", initials: "ER", product: "Enterprise Add-on", date: "Nov 25, 2026", status: "completed", amount: 1200.00 },
        { id: "#ORD-8915", customer: "Lucas Meyer", email: "lucas@hyperion.de", initials: "LM", product: "Growth Monthly", date: "Nov 24, 2026", status: "pending", amount: 299.00 }
    ];

    function getFilteredOrders() {
        return ordersData.filter((order) => {
            const matchesStatus = state.statusFilter === "all" || order.status === state.statusFilter;
            const q = state.searchQuery.toLowerCase().trim();
            const matchesSearch =
                !q ||
                order.id.toLowerCase().includes(q) ||
                order.customer.toLowerCase().includes(q) ||
                order.email.toLowerCase().includes(q) ||
                order.product.toLowerCase().includes(q);
            return matchesStatus && matchesSearch;
        });
    }

    function renderOrdersTable() {
        const filtered = getFilteredOrders();

        if (filtered.length === 0) {
            ordersTableBody.innerHTML = `
          <tr>
            <td colspan="6" class="table-empty">No matching transactions found. Try clearing your search or status filter.</td>
          </tr>
        `;
            return;
        }

        ordersTableBody.innerHTML = filtered
            .map((order) => {
                const statusLabel = order.status.charAt(0).toUpperCase() + order.status.slice(1);
                return `
            <tr>
              <td><span class="order-id">${order.id}</span></td>
              <td>
                <div class="customer-cell">
                  <div class="customer-avatar">${order.initials}</div>
                  <div class="customer-meta">
                    <span class="customer-name">${order.customer}</span>
                    <span class="customer-email">${order.email}</span>
                  </div>
                </div>
              </td>
              <td>${order.product}</td>
              <td style="color: var(--text-secondary);">${order.date}</td>
              <td><span class="status-badge ${order.status}">${statusLabel}</span></td>
              <td class="amount-cell" style="text-align: right;">$${order.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
            </tr>
          `;
            })
            .join("");
    }

    statusFilterGroup.addEventListener("click", (e) => {
        const pill = e.target.closest(".filter-pill");
        if (!pill) return;
        statusFilterGroup.querySelectorAll(".filter-pill").forEach((btn) => btn.classList.remove("is-active"));
        pill.classList.add("is-active");
        state.statusFilter = pill.getAttribute("data-status");
        renderOrdersTable();
    });

    function syncSearchInputs(value) {
        state.searchQuery = value;
        if (globalSearchInput.value !== value) globalSearchInput.value = value;
        if (tableSearchInput.value !== value) tableSearchInput.value = value;
        renderOrdersTable();
    }

    globalSearchInput.addEventListener("input", (e) => syncSearchInputs(e.target.value));
    tableSearchInput.addEventListener("input", (e) => syncSearchInputs(e.target.value));

    exportCsvBtn.addEventListener("click", () => {
        const rows = getFilteredOrders();
        const headers = ["Order ID", "Customer", "Email", "Product", "Date", "Status", "Amount"];
        const csvContent = [
            headers.join(","),
            ...rows.map((r) =>
                [r.id, `"${r.customer}"`, r.email, `"${r.product}"`, `"${r.date}"`, r.status, r.amount.toFixed(2)].join(",")
            )
        ].join("\n");

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "Vanilla-transactions.csv";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast(`Exported ${rows.length} transactions to CSV`);
    });

    newReportBtn.addEventListener("click", () => {
        showToast("Generating custom executive summary report...");
    });

    /* ========================================================================
       7. Responsive HTML5 Canvas Chart (Zero External Libraries)
       ======================================================================== */
    const chartDatasets = {
        "12m": {
            labels: ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
            revenue: [68, 74, 71, 85, 92, 88, 99, 108, 104, 118, 122, 128],
            traffic: [42, 48, 45, 56, 61, 59, 68, 74, 72, 81, 85, 91]
        },
        "6m": {
            labels: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
            revenue: [99, 108, 104, 118, 122, 128],
            traffic: [68, 74, 72, 81, 85, 91]
        }
    };

    let barHitboxes = [];

    function drawAnalyticsChart() {
        if (!canvas || !chartContainer) return;
        const ctx = canvas.getContext("2d");
        const dpr = window.devicePixelRatio || 1;
        const rect = chartContainer.getBoundingClientRect();

        if (rect.width === 0 || rect.height === 0) return;

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const width = rect.width;
        const height = rect.height;
        const styles = getComputedStyle(document.documentElement);
        const textMuted = styles.getPropertyValue("--text-muted").trim() || "#94a3b8";
        const borderColor = styles.getPropertyValue("--border-color").trim() || "#e2e8f0";
        const brandPrimary = styles.getPropertyValue("--brand-primary").trim() || "#4f46e5";
        const hoverBg = styles.getPropertyValue("--bg-surface-hover").trim() || "#f8fafc";

        const data = chartDatasets[state.chartRange];
        const padLeft = 42;
        const padRight = 16;
        const padTop = 16;
        const padBottom = 32;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;
        const maxVal = 140;
        const gridSteps = 4;

        ctx.clearRect(0, 0, width, height);

        // Horizontal grid lines & Y-axis labels
        ctx.font = "500 11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";

        for (let i = 0;i <= gridSteps;i++) {
            const val = (maxVal / gridSteps) * i;
            const y = padTop + plotH - (val / maxVal) * plotH;

            ctx.strokeStyle = borderColor;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padLeft, y);
            ctx.lineTo(width - padRight, y);
            ctx.stroke();

            ctx.fillStyle = textMuted;
            ctx.fillText(`$${Math.round(val)}k`, padLeft - 8, y);
        }

        // Bars & X-axis labels
        const groupWidth = plotW / data.labels.length;
        const barWidth = Math.min(18, Math.max(8, groupWidth * 0.28));
        const barGap = 4;
        barHitboxes = [];

        data.labels.forEach((label, idx) => {
            const groupX = padLeft + idx * groupWidth;
            const centerX = groupX + groupWidth / 2;

            barHitboxes.push({
                index: idx,
                x: groupX,
                w: groupWidth,
                centerX,
                label,
                revenue: data.revenue[idx],
                traffic: data.traffic[idx]
            });

            // Subtle column highlight on hover
            if (state.hoveredBarIndex === idx) {
                ctx.fillStyle = hoverBg;
                ctx.fillRect(groupX + 2, padTop, groupWidth - 4, plotH);
            }

            // Revenue Bar
            const revH = (data.revenue[idx] / maxVal) * plotH;
            const revX = centerX - barWidth - barGap / 2;
            const revY = padTop + plotH - revH;
            drawRoundedTopRect(ctx, revX, revY, barWidth, revH, 4, brandPrimary);

            // Traffic Bar
            const trafH = (data.traffic[idx] / maxVal) * plotH;
            const trafX = centerX + barGap / 2;
            const trafY = padTop + plotH - trafH;
            drawRoundedTopRect(ctx, trafX, trafY, barWidth, trafH, 4, "#10b981");

            // Month Label
            ctx.fillStyle = textMuted;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText(label, centerX, padTop + plotH + 10);
        });
    }

    function drawRoundedTopRect(ctx, x, y, w, h, r, color) {
        if (h <= 0) return;
        const radius = Math.min(r, h / 2, w / 2);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();
    }

    canvas.addEventListener("mousemove", (e) => {
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const hit = barHitboxes.find((b) => mouseX >= b.x && mouseX <= b.x + b.w);

        if (hit) {
            if (state.hoveredBarIndex !== hit.index) {
                state.hoveredBarIndex = hit.index;
                drawAnalyticsChart();
            }
            chartTooltip.innerHTML = `
          <div class="tooltip-title">${hit.label} 2026</div>
          <div class="tooltip-row"><span>Gross Revenue:</span><strong>$${hit.revenue}k</strong></div>
          <div class="tooltip-row"><span>Organic Sessions:</span><strong>${hit.traffic}k</strong></div>
        `;
            chartTooltip.style.left = `${hit.centerX}px`;
            chartTooltip.style.top = `${Math.max(48, e.clientY - rect.top)}px`;
            chartTooltip.classList.add("is-visible");
        } else if (state.hoveredBarIndex !== -1) {
            state.hoveredBarIndex = -1;
            chartTooltip.classList.remove("is-visible");
            drawAnalyticsChart();
        }
    });

    canvas.addEventListener("mouseleave", () => {
        state.hoveredBarIndex = -1;
        chartTooltip.classList.remove("is-visible");
        drawAnalyticsChart();
    });

    chartTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            chartTabs.forEach((t) => t.classList.remove("is-active"));
            tab.classList.add("is-active");
            state.chartRange = tab.getAttribute("data-range");
            state.hoveredBarIndex = -1;
            chartTooltip.classList.remove("is-visible");
            drawAnalyticsChart();
        });
    });

    /* ========================================================================
       8. Initial Render
       ======================================================================== */
    renderOrdersTable();
    drawAnalyticsChart();
})();

/* ========================
9. Progress Inicators
=========================== */

const cards = [...document.querySelectorAll("[data-type]")].map((el) => ({
    type: el.dataset.type,
    target: Number(el.dataset.target),
    color: el.dataset.color,
    fill: el.querySelector(".bar-fill"),
    linearText: el.querySelector(".linear-value"),
    ring: el.querySelector(".ring"),
    ringText: el.querySelector(".ring span")
}));

cards.forEach((c) => {
    if (c.fill) c.fill.style.background = c.color;
    if (c.ring) c.ring.style.background = `conic-gradient(${c.color} 0deg, var(--track) 0deg)`;
});

const start = performance.now(), duration = 800;
(function tick(now) {
    const e = 1 - Math.pow(1 - Math.min(1, (now - start) / duration), 3);
    cards.forEach((c) => {
        const v = c.target * e, pct = Math.round(v) + "%";
        if (c.type === "linear") {
            c.fill.style.width = v + "%";
            c.linearText.textContent = pct;
        } else {
            c.ring.style.background = `conic-gradient(${c.color} ${(v / 100) * 360}deg, var(--track) 0deg)`;
            c.ringText.textContent = pct;
        }
    });
    if (now - start < duration) requestAnimationFrame(tick);
})(start);

/* ========================
10. Preloader Inicators
=========================== */

    const startTime = Date.now();
    const minDisplayTime = 1000; // 500ms minimum display time

    window.addEventListener('load', () => {
      const elapsedTime = Date.now() - startTime;
      const remainingTime = Math.max(0, minDisplayTime - elapsedTime);

      setTimeout(() => {
        const preloader = document.getElementById('preloader');
        preloader.classList.add('hidden');

        // Remove element from DOM after CSS fade-out completes
        preloader.addEventListener('transitionend', () => {
          preloader.remove();
        });
      }, remainingTime);
    });