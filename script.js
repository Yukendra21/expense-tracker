document.addEventListener('DOMContentLoaded', () => {
    let expenses = JSON.parse(localStorage.getItem('expense_data')) || [];
    let startingBalance = parseFloat(localStorage.getItem('expense_balance')) || 0;
    let currentViewMonth = new Date();

    const categoryConfig = {
        'Food': { color: '#f59e0b' },
        'Bills': { color: '#ef4444' },
        'Travel': { color: '#3b82f6' },
        'Shopping': { color: '#ec4899' },
        'Others': { color: '#8b5cf6' }
    };

    const navLinks = document.querySelectorAll('.nav-link');
    const views = document.querySelectorAll('.view');
    const sidebar = document.getElementById('sidebar');

    const formatMoney = (amount) => {
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);
    };

    function init() {
        const today = new Date();
        document.getElementById('headerDateFull').textContent = today.toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
        document.getElementById('filterDate').value = today.toISOString().slice(0, 7);
        document.getElementById('date').value = today.toISOString().split('T')[0];

        if (!localStorage.getItem('expense_balance')) {
            showModal();
        }
        updateAll();
    }

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navLinks.forEach(n => n.classList.remove('active'));
            link.classList.add('active');

            views.forEach(v => v.classList.remove('active'));
            document.getElementById(link.dataset.target).classList.add('active');

            if (window.innerWidth <= 768) {
                sidebar.classList.remove('open');
            }
            updateAll();
        });
    });

    document.querySelector('.view-all-btn').addEventListener('click', () => {
        document.querySelector('[data-target="historyView"]').click();
    });

    document.getElementById('menuBtn').addEventListener('click', () => sidebar.classList.add('open'));
    document.getElementById('closeSidebarBtn').addEventListener('click', () => sidebar.classList.remove('open'));

    document.getElementById('editBudgetBtn').addEventListener('click', () => {
        document.getElementById('budgetInput').value = startingBalance || '';
        showModal();
    });

    document.getElementById('cancelBudgetBtn').addEventListener('click', hideModal);
    document.getElementById('saveBudgetBtn').addEventListener('click', () => {
        let val = parseFloat(document.getElementById('budgetInput').value);
        if (!isNaN(val)) {
            startingBalance = val;
            localStorage.setItem('expense_balance', startingBalance);
            updateBalance();
            hideModal();
            showToast('Balance updated');
        }
    });

    function showModal() { document.getElementById('budgetModal').style.display = 'flex'; }
    function hideModal() { document.getElementById('budgetModal').style.display = 'none'; }

    document.getElementById('prevMonth').addEventListener('click', () => {
        currentViewMonth.setMonth(currentViewMonth.getMonth() - 1);
        updateDashboard();
    });

    document.getElementById('nextMonth').addEventListener('click', () => {
        currentViewMonth.setMonth(currentViewMonth.getMonth() + 1);
        updateDashboard();
    });

    document.getElementById('expenseForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const amount = parseFloat(document.getElementById('amount').value);
        const category = document.getElementById('category').value;
        const date = document.getElementById('date').value;
        const desc = document.getElementById('description').value || category;

        expenses.push({ id: Date.now().toString(), amount, category, date, desc });
        localStorage.setItem('expense_data', JSON.stringify(expenses));

        document.getElementById('amount').value = '';
        document.getElementById('description').value = '';
        document.getElementById('category').value = '';

        showToast('Expense added');
        document.querySelector('[data-target="homeView"]').click();
    });

    ['searchDesc', 'filterDate', 'filterCategory'].forEach(id => {
        document.getElementById(id).addEventListener('input', renderHistory);
    });

    document.getElementById('clearFiltersBtn').addEventListener('click', () => {
        document.getElementById('searchDesc').value = '';
        document.getElementById('filterDate').value = '';
        document.getElementById('filterCategory').value = 'All';
        renderHistory();
    });

    function updateAll() {
        updateBalance();
        updateDashboard();
        renderHistory();
        renderCategories();
    }

    function updateBalance() {
        const total = expenses.reduce((sum, e) => sum + e.amount, 0);
        const rem = startingBalance - total;
        const el = document.getElementById('headerBalance');
        el.textContent = formatMoney(rem);
        el.style.color = rem < 0 ? '#ef4444' : 'inherit';
    }

    function updateDashboard() {
        const now = new Date();
        const isCurrentMonth = now.getMonth() === currentViewMonth.getMonth() && now.getFullYear() === currentViewMonth.getFullYear();
        document.getElementById('currentMonthDisplay').textContent = isCurrentMonth ? 'This Month' : currentViewMonth.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

        const monthExp = expenses.filter(e => {
            const d = new Date(e.date);
            return d.getMonth() === currentViewMonth.getMonth() && d.getFullYear() === currentViewMonth.getFullYear();
        });

        const todayStr = now.toISOString().split('T')[0];
        const todayTotal = expenses.filter(e => e.date === todayStr).reduce((s, e) => s + e.amount, 0);
        document.getElementById('todayExpense').textContent = formatMoney(todayTotal);

        const monthTotal = monthExp.reduce((s, e) => s + e.amount, 0);
        document.getElementById('monthExpense').textContent = formatMoney(monthTotal);

        const catTotals = {};
        monthExp.forEach(e => catTotals[e.category] = (catTotals[e.category] || 0) + e.amount);

        let highest = 'None', mVal = 0;
        for (let [c, v] of Object.entries(catTotals)) {
            if (v > mVal) { mVal = v; highest = c; }
        }
        document.getElementById('highestCategory').textContent = highest;

        renderRecentList();
        renderChart(monthExp, catTotals, monthTotal);
    }

    function renderRecentList() {
        const list = document.getElementById('homeRecentList');
        list.innerHTML = '';
        const sorted = [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
        if (!sorted.length) {
            list.innerHTML = '<div class="empty-text">No recent expenses</div>';
            return;
        }
        sorted.forEach(item => {
            const dateStr = new Date(item.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
            list.innerHTML += `
                <div class="recent-item">
                    <div class="recent-info">
                        <strong>${item.desc}</strong>
                        <small>${item.category} &bull; ${dateStr}</small>
                    </div>
                    <div class="recent-amount">-${formatMoney(item.amount)}</div>
                </div>
            `;
        });
    }

    function renderChart(monthData, totals, grandTotal) {
        const canvas = document.getElementById('expenseChart');
        const ctx = canvas.getContext('2d');
        const empty = document.getElementById('chartEmptyState');
        const legend = document.getElementById('chartLegend');

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        legend.innerHTML = '';

        if (!monthData.length) {
            empty.style.display = 'block';
            return;
        }
        empty.style.display = 'none';

        let currentAngle = -0.5 * Math.PI;
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const radius = Math.min(cx, cy) - 10;

        Object.keys(categoryConfig).forEach(cat => {
            if (totals[cat]) {
                const sliceAngle = (totals[cat] / grandTotal) * 2 * Math.PI;
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.arc(cx, cy, radius, currentAngle, currentAngle + sliceAngle);
                ctx.closePath();
                ctx.fillStyle = categoryConfig[cat].color;
                ctx.fill();
                currentAngle += sliceAngle;

                const pct = Math.round((totals[cat] / grandTotal) * 100);
                legend.innerHTML += `
                    <div class="legend-item">
                        <span class="dot" style="background:${categoryConfig[cat].color}"></span>
                        <span>${cat} (${pct}%)</span>
                    </div>
                `;
            }
        });

        // Inner circle
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.6, 0, 2 * Math.PI);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        ctx.fillStyle = '#111827';
        ctx.font = '500 14px Inter';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Total', cx, cy - 10);
        let displayTotal = grandTotal > 100000 ? '₹' + (grandTotal / 100000).toFixed(1) + 'L' : formatMoney(grandTotal);
        ctx.fillText(displayTotal, cx, cy + 10);
    }

    function renderHistory() {
        const tbody = document.getElementById('historyTableBody');
        const search = document.getElementById('searchDesc').value.toLowerCase();
        const mDate = document.getElementById('filterDate').value;
        const cFilter = document.getElementById('filterCategory').value;

        tbody.innerHTML = '';
        let filtered = [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date));

        if (search) filtered = filtered.filter(e => e.desc.toLowerCase().includes(search));
        if (mDate) filtered = filtered.filter(e => e.date.startsWith(mDate));
        if (cFilter && cFilter !== 'All') filtered = filtered.filter(e => e.category === cFilter);

        const table = document.getElementById('expenseTable');
        const empty = document.getElementById('historyEmptyState');

        if (!filtered.length) {
            table.style.display = 'none';
            empty.classList.remove('hidden');
        } else {
            table.style.display = 'table';
            empty.classList.add('hidden');

            filtered.forEach(item => {
                const dateStr = new Date(item.date).toLocaleDateString('en-IN');
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${dateStr}</td>
                    <td>${item.desc}</td>
                    <td>${item.category}</td>
                    <td>${formatMoney(item.amount)}</td>
                    <td style="text-align: right;">
                        <button class="delete-btn" data-id="${item.id}">&times;</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });

            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    if (confirm('Delete this expense?')) {
                        expenses = expenses.filter(x => x.id !== e.target.dataset.id);
                        localStorage.setItem('expense_data', JSON.stringify(expenses));
                        updateAll();
                        showToast('Deleted');
                    }
                });
            });
        }
    }

    function renderCategories() {
        const container = document.getElementById('categoryBreakdownList');
        container.innerHTML = '';

        const totals = {};
        expenses.forEach(e => totals[e.category] = (totals[e.category] || 0) + e.amount);

        Object.keys(categoryConfig).forEach(cat => {
            const amt = totals[cat] || 0;
            container.innerHTML += `
                <div class="category-card">
                    <h4>${cat}</h4>
                    <p class="cat-amt">${formatMoney(amt)}</p>
                </div>
            `;
        });
    }

    function showToast(msg) {
        const t = document.getElementById('toast');
        t.textContent = msg;
        t.style.display = 'block';
        setTimeout(() => t.style.display = 'none', 2500);
    }

    init();
});
