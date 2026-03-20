const API_BASE = 'https://api.opendota.com/api';

// 缓存英雄数据
let heroesCache = null;
let targetPlayerId = '';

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

// 获取分路名称
function getLaneName(laneRole) {
    switch (laneRole) {
        case 1: return '优势路';
        case 2: return '中路';
        case 3: return '劣势路';
        default: return '未知';
    }
}

// 获取对应的对手分路
function getOpposingLane(laneRole) {
    if (laneRole === 1) return 3; // Safe vs Off
    if (laneRole === 3) return 1; // Off vs Safe
    if (laneRole === 2) return 2; // Mid vs Mid
    return null;
}

// 获取对位信息（基于分路）
function getLaneMatchup(players, playerData) {
    const playerSlot = playerData.player_slot;
    const laneRole = playerData.lane_role;
    const isRadiant = playerSlot < 128;
    
    if (!laneRole) return null;
    
    const opposingLane = getOpposingLane(laneRole);
    if (!opposingLane) return null;
    
    // 获取同队同分路的所有玩家
    const myTeamOnLane = players.filter(p => {
        const pIsRadiant = p.player_slot < 128;
        return pIsRadiant === isRadiant && p.lane_role === laneRole;
    });
    
    // 获取对手对应分路的所有玩家
    const oppTeamOnLane = players.filter(p => {
        const pIsRadiant = p.player_slot < 128;
        return pIsRadiant !== isRadiant && p.lane_role === opposingLane;
    });
    
    const laneName = getLaneName(laneRole);
    
    return {
        laneName,
        myTeam: myTeamOnLane,
        oppTeam: oppTeamOnLane
    };
}

// 渲染玩家卡片
function renderPlayerCard(player, heroesData, isSelf = false) {
    if (!player) return '<div class="lane-player-card empty">-</div>';
    
    const hero = heroesData.find(h => h.id === player.hero_id);
    const heroName = hero ? hero.localized_name : '未知英雄';
    const heroImg = hero ? getHeroImageUrl(hero.name) : '';
    
    const tenMinGold = player.gold_t && player.gold_t.length > 9 ? player.gold_t[9] : null;
    const tenMinLh = player.lh_t && player.lh_t.length > 9 ? player.lh_t[9] : null;
    const tenMinDn = player.dn_t && player.dn_t.length > 9 ? player.dn_t[9] : null;
    
    return `
        <div class="lane-player-card ${isSelf ? 'self' : ''}">
            <div class="lane-player-header">
                ${heroImg ? `<img src="${heroImg}" alt="${heroName}">` : ''}
                <div class="lane-player-info">
                    <div class="lane-player-name">${heroName}</div>
                    <div class="lane-player-label">${player.personaname || '匿名'}</div>
                </div>
            </div>
            <div class="lane-player-stats">
                <div class="lane-player-stat">
                    <span class="stat-name">金钱</span>
                    <span class="stat-value">${tenMinGold !== null ? tenMinGold.toLocaleString() : '-'}</span>
                </div>
                <div class="lane-player-stat">
                    <span class="stat-name">正补</span>
                    <span class="stat-value">${tenMinLh !== null ? tenMinLh : '-'}</span>
                </div>
                <div class="lane-player-stat">
                    <span class="stat-name">反补</span>
                    <span class="stat-value">${tenMinDn !== null ? tenMinDn : '-'}</span>
                </div>
            </div>
        </div>
    `;
}

// 加载比赛详情
async function loadMatchDetail() {
    const urlParams = new URLSearchParams(window.location.search);
    const matchId = urlParams.get('id');
    targetPlayerId = urlParams.get('player') || '153026320';

    if (!matchId) {
        showError('未指定比赛ID');
        return;
    }

    try {
        const [matchResponse, heroesData] = await Promise.all([
            axios.get(`${API_BASE}/matches/${matchId}`),
            getHeroes()
        ]);

        const match = matchResponse.data;
        displayMatchDetail(match, heroesData);
    } catch (error) {
        console.error('加载比赛详情失败:', error);
        showError('加载比赛详情失败');
    }
}

// 显示比赛详情
function displayMatchDetail(match, heroesData) {
    const playerData = match.players?.find(p => p.account_id === parseInt(targetPlayerId));
    
    if (!playerData) {
        showError('未找到该玩家数据');
        return;
    }

    const hero = heroesData.find(h => h.id === playerData.hero_id);
    const heroName = hero ? hero.localized_name : '未知英雄';
    const heroImg = hero ? getHeroImageUrl(hero.name) : '';
    
    const win = playerData.player_slot < 128 ? match.radiant_win : !match.radiant_win;
    const duration = Math.floor(match.duration / 60);
    const seconds = match.duration % 60;
    const isRadiant = playerData.player_slot < 128;

    // 获取对位信息（基于分路）
    const matchup = getLaneMatchup(match.players, playerData);
    
    // 渲染对位对比
    const laneComparisonEl = document.getElementById('laneComparison');
    if (matchup && (matchup.myTeam.length > 0 || matchup.oppTeam.length > 0)) {
        let myTeamHtml = '';
        matchup.myTeam.forEach(p => {
            const isSelf = p.account_id === parseInt(targetPlayerId);
            myTeamHtml += renderPlayerCard(p, heroesData, isSelf);
        });
        
        let oppTeamHtml = '';
        matchup.oppTeam.forEach(p => {
            oppTeamHtml += renderPlayerCard(p, heroesData, false);
        });

        laneComparisonEl.innerHTML = `
            <div class="lane-comparison-title">${matchup.laneName}对位 (前10分钟)</div>
            <div class="lane-matchup">
                <div class="lane-team">
                    <div class="lane-team-label ${isRadiant ? 'radiant' : 'dire'}">
                        ${isRadiant ? '天辉' : '夜魇'}
                    </div>
                    <div class="lane-team-players">
                        ${myTeamHtml || '<div class="lane-player-card empty">无数据</div>'}
                    </div>
                </div>
                <div class="lane-vs">VS</div>
                <div class="lane-team">
                    <div class="lane-team-label ${isRadiant ? 'dire' : 'radiant'}">
                        ${isRadiant ? '夜魇' : '天辉'}
                    </div>
                    <div class="lane-team-players">
                        ${oppTeamHtml || '<div class="lane-player-card empty">无数据</div>'}
                    </div>
                </div>
            </div>
        `;
        laneComparisonEl.style.display = 'block';
    }

    // 渲染英雄信息
    document.getElementById('heroInfo').innerHTML = `
        ${heroImg ? `<img src="${heroImg}" alt="${heroName}" class="detail-hero-img">` : ''}
        <div class="detail-hero-name">${heroName}</div>
        <div class="detail-position">分路: ${matchup ? matchup.laneName : '未知'}</div>
        <div class="detail-result ${win ? 'win' : 'lose'}">${win ? '胜利' : '失败'}</div>
    `;

    // 渲染比赛统计
    const tenMinGoldDisplay = playerData.gold_t && playerData.gold_t.length > 9 ? playerData.gold_t[9].toLocaleString() : '-';
    document.getElementById('matchStats').innerHTML = `
        <div class="detail-stat">
            <div class="detail-stat-label">比赛时长</div>
            <div class="detail-stat-value">${duration}:${seconds.toString().padStart(2, '0')}</div>
        </div>
        <div class="detail-stat">
            <div class="detail-stat-label">K/D/A</div>
            <div class="detail-stat-value">${playerData.kills || 0}/${playerData.deaths || 0}/${playerData.assists || 0}</div>
        </div>
        <div class="detail-stat">
            <div class="detail-stat-label">正补/反补</div>
            <div class="detail-stat-value">${playerData.last_hits || 0}/${playerData.denies || 0}</div>
        </div>
        <div class="detail-stat">
            <div class="detail-stat-label">GPM/XPM</div>
            <div class="detail-stat-value">${playerData.gold_per_min || 0}/${playerData.xp_per_min || 0}</div>
        </div>
        <div class="detail-stat">
            <div class="detail-stat-label">英雄伤害</div>
            <div class="detail-stat-value">${(playerData.hero_damage || 0).toLocaleString()}</div>
        </div>
        <div class="detail-stat">
            <div class="detail-stat-label">建筑伤害</div>
            <div class="detail-stat-value">${(playerData.tower_damage || 0).toLocaleString()}</div>
        </div>
        <div class="detail-stat">
            <div class="detail-stat-label">10分钟金钱</div>
            <div class="detail-stat-value">${tenMinGoldDisplay}</div>
        </div>
        <div class="detail-stat">
            <div class="detail-stat-label">经济转化比</div>
            <div class="detail-stat-value">${playerData.total_gold ? ((playerData.hero_damage / playerData.total_gold) * 100).toFixed(1) + '%' : '-'}</div>
        </div>
    `;

    // 渲染所有玩家
    displayAllPlayers(match.players, heroesData);

    document.getElementById('loading').style.display = 'none';
    document.getElementById('matchContent').style.display = 'block';
}

// 获取分路简写
function getLaneShortName(laneRole) {
    switch (laneRole) {
        case 1: return '优势';
        case 2: return '中路';
        case 3: return '劣势';
        default: return '-';
    }
}

// 显示所有玩家
function displayAllPlayers(players, heroesData) {
    const container = document.getElementById('allPlayers');
    
    const radiantPlayers = players.filter(p => p.player_slot < 128);
    const direPlayers = players.filter(p => p.player_slot >= 128);

    const renderTeam = (teamPlayers, teamName, isRadiant) => {
        let html = `<div class="team-section"><div class="team-name ${isRadiant ? 'radiant' : 'dire'}">${teamName}</div>`;
        
        teamPlayers.forEach(p => {
            const hero = heroesData.find(h => h.id === p.hero_id);
            const heroName = hero ? hero.localized_name : '未知英雄';
            const heroImg = hero ? getHeroImageUrl(hero.name) : '';
            const isTarget = p.account_id === parseInt(targetPlayerId);
            const lane = getLaneShortName(p.lane_role);
            
            html += `
                <div class="player-row ${isTarget ? 'target-player' : ''}">
                    ${heroImg ? `<img src="${heroImg}" alt="${heroName}" class="player-hero-img">` : '<div class="player-hero-img"></div>'}
                    <div class="player-pos">${lane}</div>
                    <div class="player-name">${p.personaname || '匿名'}</div>
                    <div class="player-kda">${p.kills}/${p.deaths}/${p.assists}</div>
                    <div class="player-lh">${p.last_hits}/${p.denies}</div>
                    <div class="player-gpm">${p.gold_per_min}</div>
                </div>
            `;
        });
        
        html += '</div>';
        return html;
    };

    container.innerHTML = renderTeam(radiantPlayers, '天辉', true) + renderTeam(direPlayers, '夜魇', false);
}

// 显示错误
function showError(message) {
    document.getElementById('loading').style.display = 'none';
    document.getElementById('error').style.display = 'block';
    document.getElementById('errorMessage').textContent = message;
}

// 页面加载
document.addEventListener('DOMContentLoaded', function() {
    loadMatchDetail();
});
