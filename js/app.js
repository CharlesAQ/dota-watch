const API_BASE = 'https://api.opendota.com/api';

// 天梯排名对应名称
const RANK_NAMES = {
    11: '先锋 1', 12: '先锋 2', 13: '先锋 3', 14: '先锋 4', 15: '先锋 5',
    21: '卫士 1', 22: '卫士 2', 23: '卫士 3', 24: '卫士 4', 25: '卫士 5',
    31: '中军 1', 32: '中军 2', 33: '中军 3', 34: '中军 4', 35: '中军 5',
    41: '统帅 1', 42: '统帅 2', 43: '统帅 3', 44: '统帅 4', 45: '统帅 5',
    51: '传奇 1', 52: '传奇 2', 53: '传奇 3', 54: '传奇 4', 55: '传奇 5',
    61: '万古流芳 1', 62: '万古流芳 2', 63: '万古流芳 3', 64: '万古流芳 4', 65: '万古流芳 5',
    71: '超凡入圣 1', 72: '超凡入圣 2', 73: '超凡入圣 3', 74: '超凡入圣 4', 75: '超凡入圣 5',
    80: '冠绝一世'
};

// 缓存英雄数据
let heroesCache = null;
let recentMatchIds = [];
let currentPlayerId = '';

// 获取英雄数据
async function getHeroes() {
    if (heroesCache) return heroesCache;
    try {
        const response = await axios.get(`${API_BASE}/heroes`);
        heroesCache = response.data;
        return heroesCache;
    } catch (error) {
        console.error('获取英雄数据失败:', error);
        return [];
    }
}

// 获取英雄图片URL
function getHeroImageUrl(heroName) {
    if (!heroName) return '';
    const formattedName = heroName
        .replace('npc_dota_hero_', '')
        .replace(/ /g, '_');
    return `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${formattedName}.png`;
}

// 判断是否获胜
function isWin(match) {
    return match.player_slot < 128 ? match.radiant_win : !match.radiant_win;
}

// 计算本周/本月胜率
function calculateWinRates(matches) {
    const now = Date.now();
    const oneWeekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const oneMonthAgo = now - 30 * 24 * 60 * 60 * 1000;

    let weeklyWins = 0, weeklyTotal = 0, weeklyLosses = 0;
    let monthlyWins = 0, monthlyTotal = 0, monthlyLosses = 0;

    matches.forEach(match => {
        const matchTime = match.start_time * 1000;
        const win = isWin(match);

        if (matchTime >= oneWeekAgo) {
            weeklyTotal++;
            if (win) weeklyWins++;
            else weeklyLosses++;
        }

        if (matchTime >= oneMonthAgo) {
            monthlyTotal++;
            if (win) monthlyWins++;
            else monthlyLosses++;
        }
    });

    return {
        weeklyRate: weeklyTotal > 0 ? ((weeklyWins / weeklyTotal) * 100).toFixed(1) : 0,
        weeklyWins,
        weeklyLosses,
        monthlyRate: monthlyTotal > 0 ? ((monthlyWins / monthlyTotal) * 100).toFixed(1) : 0,
        monthlyWins,
        monthlyLosses
    };
}

// 加载玩家数据
async function loadPlayerData(playerId) {
    currentPlayerId = playerId;
    showLoading();
    hideError();
    hideResult();

    try {
        const [playerData, recentMatches, heroes] = await Promise.all([
            axios.get(`${API_BASE}/players/${playerId}`),
            axios.get(`${API_BASE}/players/${playerId}/recentMatches`),
            axios.get(`${API_BASE}/players/${playerId}/heroes`)
        ]);

        displayPlayerInfo(playerData.data, recentMatches.data, heroes.data);
    } catch (error) {
        console.error('查询失败:', error);
        showError('查询失败，请稍后重试');
    } finally {
        hideLoading();
    }
}

// 显示玩家信息
function displayPlayerInfo(player, recentMatches, heroes) {
    document.getElementById('playerName').textContent = player.profile?.personaname || '未知玩家';
    document.getElementById('playerIdDisplay').textContent = `ID: ${player.profile?.account_id || '-'}`;
    document.getElementById('avatar').src = player.profile?.avatarfull || '';

    const rankBadge = document.getElementById('rankBadge');
    if (player.rank_tier) {
        const rankName = RANK_NAMES[player.rank_tier] || `等级 ${player.rank_tier}`;
        rankBadge.textContent = player.leaderboard_rank ? `🏆 ${rankName} #${player.leaderboard_rank}` : `⭐ ${rankName}`;
        rankBadge.style.display = 'inline-block';
    } else {
        rankBadge.style.display = 'none';
    }

    const winRates = calculateWinRates(recentMatches);
    document.getElementById('weeklyWinRate').textContent = `${winRates.weeklyRate}%`;
    document.getElementById('weeklyDetail').textContent = `${winRates.weeklyWins}胜 ${winRates.weeklyLosses}负`;
    document.getElementById('monthlyWinRate').textContent = `${winRates.monthlyRate}%`;
    document.getElementById('monthlyDetail').textContent = `${winRates.monthlyWins}胜 ${winRates.monthlyLosses}负`;

    displayRecentMatches(recentMatches.slice(0, 20));
    displayTopHeroes(heroes.slice(0, 10));

    // 存储最近10场比赛ID供解析使用
    recentMatchIds = recentMatches.slice(0, 10).map(m => m.match_id);

    showResult();
}

// 跳转到比赛详情页面
function goToMatchDetail(matchId) {
    window.location.href = `match.html?id=${matchId}&player=${currentPlayerId}`;
}

// 显示最近战绩
function displayRecentMatches(matches) {
    const container = document.getElementById('recentMatches');
    container.innerHTML = '';

    getHeroes().then(heroesData => {
        matches.forEach(match => {
            const hero = heroesData.find(h => h.id === match.hero_id);
            const heroName = hero ? hero.localized_name : '未知英雄';
            const heroImg = hero ? getHeroImageUrl(hero.name) : '';
            
            const win = isWin(match);
            
            const item = document.createElement('div');
            item.className = `match-item ${win ? 'win' : 'lose'}`;
            item.onclick = () => goToMatchDetail(match.match_id);
            item.innerHTML = `
                ${heroImg ? `<img src="${heroImg}" alt="${heroName}" class="match-hero">` : '<div class="match-hero"></div>'}
                <div class="match-info">
                    <div class="match-result ${win ? 'win' : 'lose'}">${win ? '胜' : '负'}</div>
                </div>
                <div class="match-kda">${match.kills}/${match.deaths}/${match.assists}</div>
            `;
            container.appendChild(item);
        });
    });
}

// 请求解析比赛
async function requestParseMatches() {
    if (recentMatchIds.length === 0) {
        showParseStatus('没有可解析的比赛ID', 'error');
        return;
    }

    const btn = document.getElementById('parseBtn');
    const btnText = btn.querySelector('.parse-btn-text');
    const btnLoading = btn.querySelector('.parse-btn-loading');
    
    btn.disabled = true;
    btnText.style.display = 'none';
    btnLoading.style.display = 'inline';
    showParseStatus('正在提交解析请求...', 'info');

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < recentMatchIds.length; i++) {
        const matchId = recentMatchIds[i];
        showParseStatus(`正在请求解析第 ${i + 1}/${recentMatchIds.length} 场比赛...`, 'info');
        
        try {
            await axios.post(`${API_BASE}/request/${matchId}`);
            successCount++;
        } catch (error) {
            console.error(`请求解析比赛 ${matchId} 失败:`, error);
            failCount++;
        }
        
        // 等待1秒避免请求过快
        if (i < recentMatchIds.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    }

    btn.disabled = false;
    btnText.style.display = 'inline';
    btnLoading.style.display = 'none';

    if (failCount === 0) {
        showParseStatus(`成功提交 ${successCount} 场比赛的解析请求！请等待几分钟后查看详情。`, 'success');
    } else {
        showParseStatus(`提交完成：成功 ${successCount} 场，失败 ${failCount} 场`, 'warning');
    }
}

// 显示解析状态
function showParseStatus(message, type) {
    const statusEl = document.getElementById('parseStatus');
    statusEl.style.display = 'block';
    statusEl.textContent = message;
    statusEl.className = 'parse-status ' + type;
}

// 显示常用英雄
function displayTopHeroes(heroes) {
    const container = document.getElementById('topHeroes');
    container.innerHTML = '';

    getHeroes().then(heroesData => {
        heroes.forEach(heroStat => {
            const hero = heroesData.find(h => h.id === heroStat.hero_id);
            if (!hero) return;

            const item = document.createElement('div');
            item.className = 'hero-item';
            item.innerHTML = `
                <img src="${getHeroImageUrl(hero.name)}" alt="${hero.localized_name}">
                <div class="hero-name">${hero.localized_name}</div>
                <div class="hero-games">${heroStat.games}场</div>
            `;
            container.appendChild(item);
        });
    });
}

// UI控制函数
function showLoading() {
    document.getElementById('loading').style.display = 'block';
}

function hideLoading() {
    document.getElementById('loading').style.display = 'none';
}

function showResult() {
    document.getElementById('result').style.display = 'block';
}

function hideResult() {
    document.getElementById('result').style.display = 'none';
}

function showError(message) {
    document.getElementById('errorMessage').textContent = message;
    document.getElementById('error').style.display = 'block';
}

function hideError() {
    document.getElementById('error').style.display = 'none';
}

document.addEventListener('DOMContentLoaded', function() {
    getHeroes();
});
