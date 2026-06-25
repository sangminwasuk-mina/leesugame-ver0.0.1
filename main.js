// Game Data Definitions
const BUILDINGS = {
    market:         { id: 'market',         name: '시장',       icon: '💰', color: '#f59e0b', desc: '노드 이동마다 골드 +3' },
    blacksmith:     { id: 'blacksmith',     name: '대장간',     icon: '⚒️', color: '#94a3b8', desc: '활성화 시 바리케이드 상점 해금' },
    residence:      { id: 'residence',      name: '주거지',     icon: '🏠', color: '#3b82f6', desc: '인구 최대치 +1' },
    barracks:       { id: 'barracks',       name: '병영',       icon: '⚔️', color: '#ef4444', desc: '인구 1 소모 → 부대 1 징집' },
    temple:         { id: 'temple',         name: '사원',       icon: '⛪', color: '#a78bfa', desc: '노드 이동마다 모든 부대 HP +1 회복' },
    farm:           { id: 'farm',           name: '농장',       icon: '🌾', color: '#22c55e', desc: '노드 이동마다 인구 +1 (주거지 인접 시 +2)' },
    merchant_guild: { id: 'merchant_guild', name: '상인 연합', icon: '⚖️', color: '#fbbf24', desc: '인접한 시장 하나당 골드 수입 +7 증가' },
    factory:        { id: 'factory',        name: '공장',       icon: '🏭', color: '#64748b', desc: '고급 전투 구조물 상점 해금' },
    cathedral:      { id: 'cathedral',      name: '대성당',     icon: '⛩️', color: '#c084fc', desc: '노드 이동마다 인구 +1, 갑판의 사원 1개당 골드 +1' },
    complex_residence: { id: 'complex_residence', name: '복합주거지', icon: '🏙️', color: '#60a5fa', desc: '최대 인구 +2, 공장/대장간 인접 시 노드당 골드 +1' },
    shrine:         { id: 'shrine',         name: '성소',       icon: '🕊️', color: '#fbcfe8', desc: '대성당 1개당 골드 +2, 사원 1개당 부대 체력 회복량 +1' },
    knight_family:  { id: 'knight_family',  name: '기사단 가문', icon: '⚜️', color: '#8b5cf6', desc: '노드당 인구 2를 소모하여 훈련병 2기 생산. 검사->기사단 전직 해금' },
    ninjutsu_dojo:  { id: 'ninjutsu_dojo',  name: '인술도장', icon: '🏯', color: '#10b981', desc: '노드 이동마다 골드 +3, 암살자->귀신닌자 전직 해금' }
};

const COMBAT_STRUCTURES = {
    spawn:           { id: 'spawn',           name: '출전 위치', icon: '🚩', color: '#3b82f6', cost: 0, desc: '유닛이 출전할 위치' },
    barricade:       { id: 'barricade',       name: '바리케이드', icon: '🚧', color: '#f59e0b', cost: 20, desc: '적의 이동을 막는 벽 (체력 50)' },
    heavy_barricade: { id: 'heavy_barricade', name: '방호벽',     icon: '🧱', color: '#94a3b8', cost: 40, desc: '더 튼튼한 방어벽 (체력 150)' },
    spike:           { id: 'spike',           name: '스파이크',   icon: '🪡', color: '#ef4444', cost: 30, desc: '근접한 적에게 지속 피해를 줌' },
    trap:            { id: 'trap',            name: '덫',         icon: '🪤', color: '#a78bfa', cost: 50, desc: '적 접근 시 막대한 광역 피해 후 파괴' }
};

// State
let gameState = {
    screen: 'start', // start, placement, map, combat
    currentStage: 1, // Stage 1 to 10
    resources: { gold: 100, pop: 5, maxPop: 10, power: 5 },
    inventory: ['market', 'blacksmith', 'residence', 'barracks'], // Fixed starting buildings
    deck: Array(16).fill(null), // 4x4 grid (buildings)
    structures: Array(24).fill(null), // 4x6 grid (combat structures on battlefield)
    ownedStructures: ['spawn'], // starting with 1 free spawn point
    mapNodes: [],
    currentNodeIndex: -1,
    reachableNodes: [],
    squads: [] // player squads
};

// DOM Elements
const screens = {
    start: document.getElementById('start-screen'),
    placement: document.getElementById('placement-screen'),
    map: document.getElementById('map-screen'),
    'combat-screen': document.getElementById('combat-screen')
};

// Initialize App
function init() {
    setupEventListeners();
    renderInventory();
    renderDeck();
}

function setupEventListeners() {
    document.getElementById('btn-start').addEventListener('click', () => {
        document.getElementById('btn-confirm-placement').classList.remove('hidden');
        document.getElementById('btn-return-map').classList.add('hidden');
        document.getElementById('squad-panel').classList.add('hidden');
        document.getElementById('placement-title').innerText = '초기 비행선 세팅';
        document.getElementById('placement-subtitle').innerText = '시작 건물을 비행선 갑판에 배치하세요.';
        switchScreen('placement');
    });
    document.getElementById('btn-confirm-placement').addEventListener('click', startGame);
    
    // Return to map from deck editor
    document.getElementById('btn-return-map').addEventListener('click', () => {
        switchScreen('map');
        updateResourceUI();
    });
    
    // View deck from map
    document.getElementById('btn-view-deck').addEventListener('click', () => {
        document.getElementById('btn-confirm-placement').classList.add('hidden');
        document.getElementById('btn-return-map').classList.remove('hidden');
        // Show squad panel if there are squads
        const squadPanel = document.getElementById('squad-panel');
        if (gameState.squads.length > 0) {
            squadPanel.classList.remove('hidden');
            renderSquads();
        } else {
            squadPanel.classList.add('hidden');
        }
        document.getElementById('placement-title').innerText = '비행선 정비';
        document.getElementById('placement-subtitle').innerText = '건물 재배치 및 부대 편성을 할 수 있습니다.';
        switchScreen('placement');
    });

    // Deck & Battlefield Tabs
    const tabDeck = document.getElementById('tab-deck');
    const tabBattle = document.getElementById('tab-battlefield');
    if (tabDeck && tabBattle) {
        tabDeck.addEventListener('click', () => switchPlacementTab('deck'));
        tabBattle.addEventListener('click', () => switchPlacementTab('battlefield'));
    }
}

function switchPlacementTab(tab) {
    const tabDeck = document.getElementById('tab-deck');
    const tabBattle = document.getElementById('tab-battlefield');
    const viewDeck = document.getElementById('view-deck');
    const viewBattle = document.getElementById('view-battlefield');

    if (tab === 'deck') {
        tabDeck.classList.add('active-tab');
        tabDeck.classList.replace('secondary-btn', 'primary-btn');
        tabBattle.classList.remove('active-tab');
        tabBattle.classList.replace('primary-btn', 'secondary-btn');
        viewDeck.classList.remove('hidden');
        viewBattle.classList.add('hidden');
        renderDeck();
    } else {
        tabBattle.classList.add('active-tab');
        tabBattle.classList.replace('secondary-btn', 'primary-btn');
        tabDeck.classList.remove('active-tab');
        tabDeck.classList.replace('primary-btn', 'secondary-btn');
        viewBattle.classList.remove('hidden');
        viewDeck.classList.add('hidden');
        renderBattlefield();
    }
}

function switchScreen(screenName) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[screenName].classList.add('active');
    gameState.screen = screenName;
}

// --- Deck & Placement Logic ---
let draggedBuilding = null;
let draggedStructure = null;

function checkStructureShop() {
    const hasBlacksmith = gameState.deck.includes('blacksmith');
    const hasFactory = gameState.deck.includes('factory');
    const panel = document.getElementById('structure-shop-panel');
    if (panel) {
        if (hasBlacksmith || hasFactory) {
            panel.classList.remove('hidden');
            renderStructureShop(hasFactory);
        } else {
            panel.classList.add('hidden');
        }
    }
}

function renderStructureShop(hasFactory) {
    const container = document.getElementById('structure-shop-grid');
    if (!container) return;
    container.innerHTML = '';

    Object.values(COMBAT_STRUCTURES).forEach(s => {
        // spawn은 상점에서 구매 불가 (기본 지급)
        if (s.id === 'spawn') return;
        // 공장이 없을 경우 고급 구조물 숨김
        if (!hasFactory && ['heavy_barricade', 'spike', 'trap'].includes(s.id)) return;
        const el = document.createElement('button');
        el.className = 'btn';
        el.style.cssText = 'display:flex; align-items:center; gap:8px; width:100%; justify-content:center; padding:10px; border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.05); color: #fff; border-radius: 8px; cursor: pointer;';
        el.innerHTML = `<span style="font-size:1.2rem;">${s.icon}</span> <span>${s.name} 구매 (${s.cost}G)</span>`;
        
        el.onclick = () => {
            // Limit 'spawn'
            if (s.id === 'spawn') {
                const totalSpawns = gameState.structures.filter(id => id === 'spawn').length + 
                                  gameState.ownedStructures.filter(id => id === 'spawn').length;
                if (totalSpawns >= 1) {
                    alert('출전 위치는 최대 1개까지만 보유하거나 배치할 수 있습니다.');
                    return;
                }
            }
            
            if (gameState.resources.gold >= s.cost) {
                gameState.resources.gold -= s.cost;
                gameState.ownedStructures.push(s.id);
                updateResourceUI();
                renderOwnedStructures();
            } else {
                alert(`골드가 부족합니다! (${s.cost}G 필요)`);
            }
        };
        
        container.appendChild(el);
    });
    
    renderOwnedStructures();
}

function renderOwnedStructures() {
    const container = document.getElementById('owned-structures-grid');
    if (!container) return;
    container.innerHTML = '';
    
    if (gameState.ownedStructures.length === 0) {
        container.innerHTML = '<span style="color:#64748b; font-size:0.8rem;">보유한 구조물이 없습니다.</span>';
        return;
    }
    
    gameState.ownedStructures.forEach((structId, idx) => {
        const s = COMBAT_STRUCTURES[structId];
        const el = document.createElement('div');
        el.className = 'building-card';
        el.draggable = true;
        el.dataset.id = s.id;
        el.dataset.idx = idx;
        el.innerHTML = `<span class="icon">${s.icon}</span><span>${s.name}</span>`;
        
        el.addEventListener('dragstart', (e) => {
            draggedStructure = s.id;
            draggedBuilding = null;
            e.dataTransfer.effectAllowed = 'move';
        });
        
        container.appendChild(el);
    });
}

function renderInventory() {
    const container = document.getElementById('initial-inventory');
    container.innerHTML = '';
    
    gameState.inventory.forEach((bId, idx) => {
        const b = BUILDINGS[bId];
        const el = document.createElement('div');
        el.className = 'building-card';
        el.draggable = true;
        el.dataset.id = b.id;
        el.dataset.idx = idx; // Track specific instance
        el.innerHTML = `<span class="icon">${b.icon}</span><span>${b.name}</span>`;
        
        el.addEventListener('dragstart', (e) => {
            draggedBuilding = bId;
            e.dataTransfer.effectAllowed = 'move';
        });
        
        container.appendChild(el);
    });
}

function renderDeck() {
    const container = document.getElementById('placement-deck');
    container.innerHTML = '';
    
    for (let i = 0; i < 16; i++) {
        const slot = document.createElement('div');
        slot.className = 'deck-slot';
        slot.dataset.index = i;
        
        // Drag over
        slot.addEventListener('dragover', (e) => {
            e.preventDefault();
            slot.classList.add('drag-over');
        });
        slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
        
        // Drop
        slot.addEventListener('drop', (e) => {
            e.preventDefault();
            slot.classList.remove('drag-over');
            if (draggedBuilding) {
                placeBuilding(draggedBuilding, i);
                draggedBuilding = null;
            }
        });

        // Click to remove
        slot.addEventListener('click', () => {
            if (gameState.deck[i]) {
                removeBuilding(i);
            }
        });

        // Render existing building
        if (gameState.deck[i]) {
            const b = BUILDINGS[gameState.deck[i]];
            slot.innerHTML = `<div class="building-card" style="border-color:${b.color}; width:100%; height:100%;"><span class="icon">${b.icon}</span></div>`;
        }
        container.appendChild(slot);
    }
    
    checkStructureShop();
}

function renderBattlefield() {
    const container = document.getElementById('placement-battlefield');
    if (!container) return;
    container.innerHTML = '';
    
    // 24 slots (4 columns x 6 rows)
    for (let i = 0; i < 24; i++) {
        const slot = document.createElement('div');
        slot.className = 'deck-slot'; // reuse same dimension styles
        slot.dataset.index = i;
        
        slot.addEventListener('dragover', (e) => {
            e.preventDefault();
            slot.classList.add('drag-over');
        });
        slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
        
        slot.addEventListener('drop', (e) => {
            e.preventDefault();
            slot.classList.remove('drag-over');
            if (draggedStructure) {
                placeStructure(draggedStructure, i);
                draggedStructure = null;
            }
        });

        slot.addEventListener('click', () => {
            if (gameState.structures[i]) {
                removeStructure(i);
            }
        });

        // Render existing structure
        if (gameState.structures[i]) {
            const s = COMBAT_STRUCTURES[gameState.structures[i]];
            slot.innerHTML = `<div class="building-card" style="border-color:${s.color}; width:100%; height:100%;"><span class="icon">${s.icon}</span></div>`;
        }
        
        container.appendChild(slot);
    }
}

function placeStructure(structId, slotIndex) {
    const existingIdx = gameState.structures[slotIndex];
    if (existingIdx) {
        removeStructure(slotIndex); // Return existing structure to inventory
    }

    // Limit 'spawn' to 1 on deck (only if placing from somewhere else, but now we use exact counts)
    if (structId === 'spawn') {
        const existingSpawnIdx = gameState.structures.indexOf('spawn');
        if (existingSpawnIdx !== -1 && existingSpawnIdx !== slotIndex) {
            removeStructure(existingSpawnIdx); // Removes existing spawn point back to owned
        }
    }

    // Remove from owned structures
    const ownedIdx = gameState.ownedStructures.indexOf(structId);
    if (ownedIdx > -1) {
        gameState.ownedStructures.splice(ownedIdx, 1);
    }
    
    gameState.structures[slotIndex] = structId;
    renderOwnedStructures();
    renderBattlefield();
}

function removeStructure(slotIndex) {
    const structId = gameState.structures[slotIndex];
    if (structId) {
        gameState.ownedStructures.push(structId);
        gameState.structures[slotIndex] = null;
        renderOwnedStructures();
        renderBattlefield();
    }
}

function placeBuilding(buildingId, slotIndex) {
    // If a building is already in the slot, return it to inventory
    if (gameState.deck[slotIndex]) {
        gameState.inventory.push(gameState.deck[slotIndex]);
    }
    
    // Remove the placed building from inventory
    const invIndex = gameState.inventory.indexOf(buildingId);
    if (invIndex > -1) {
        gameState.inventory.splice(invIndex, 1);
    }
    
    gameState.deck[slotIndex] = buildingId;
    
    renderInventory();
    renderDeck();
    checkPlacementReady();
    updateStaticEffects();
}

function removeBuilding(slotIndex) {
    if (gameState.deck[slotIndex]) {
        gameState.inventory.push(gameState.deck[slotIndex]);
        gameState.deck[slotIndex] = null;
    }
    
    renderInventory();
    renderDeck();
    checkPlacementReady();
    updateStaticEffects();
}

function checkPlacementReady() {
    // 버튼 비활성화 대신, 클릭 시 체크하도록 변경
}

function renderSquads() {
    const container = document.getElementById('squad-list');
    container.innerHTML = '';

    const SQUAD_TYPE_LABELS = {
        swordsman: { label: '검사', icon: '🗡️' },
        archer:        { label: '궁수', icon: '🏹' },
        pikeman:       { label: '창병', icon: '🛡️' },
        assassin:      { label: '암살자', icon: '🥷' },
        line_infantry: { label: '전열보병', icon: '💂' },
        cavalry:       { label: '기병대', icon: '🐎' },
        trainee:       { label: '훈련병', icon: '🧑‍🦲' },
        knight:        { label: '기사단', icon: '⚜️' },
        holy_knight:   { label: '성전기사단', icon: '✝️' },
        ghost_ninja:   { label: '귀신닌자', icon: '👺' }
    };
    const RETRAIN_COST = 20; // gold to change unit type

    if (gameState.squads.length === 0) {
        container.innerHTML = '<p style="color:#64748b;font-size:0.85rem;">병영에서 징집된 부대가 없습니다.</p>';
        return;
    }

    gameState.squads.forEach((squad, idx) => {
        const card = document.createElement('div');
        card.className = 'squad-card';

        const icon = document.createElement('div');
        icon.style.fontSize = '1.6rem';
        icon.innerText = SQUAD_TYPE_LABELS[squad.type].icon;

        const typeLabel = document.createElement('div');
        typeLabel.style.cssText = 'font-size:0.75rem;font-weight:600;color:#cbd5e1;';
        typeLabel.innerText = SQUAD_TYPE_LABELS[squad.type].label;

        const hpLabel = document.createElement('div');
        hpLabel.className = 'squad-hp';
        hpLabel.innerText = `HP ${squad.hp}/9`;

        // Main Toggle Button for Retraining
        const toggleTrainBtn = document.createElement('button');
        toggleTrainBtn.className = 'squad-dismiss-btn';
        toggleTrainBtn.style.cssText = 'color:#f59e0b; border-color:rgba(245,158,11,0.4); background:rgba(245,158,11,0.1); margin-top:4px;';
        toggleTrainBtn.innerText = '🔄 전직하기';
        
        // Training buttons container (hidden by default)
        const trainArea = document.createElement('div');
        trainArea.style.cssText = 'display:none; flex-direction:column; gap:4px; width:100%; margin-top:4px; border:1px dashed rgba(245,158,11,0.3); padding:4px; border-radius:4px;';
        
        toggleTrainBtn.addEventListener('click', () => {
            trainArea.style.display = trainArea.style.display === 'none' ? 'flex' : 'none';
        });

        Object.entries(SQUAD_TYPE_LABELS).forEach(([key, val]) => {
            if (key === squad.type) return; // skip current
            if (key === 'trainee') return; // Cannot train INTO a trainee

            let cost = (squad.type === 'trainee') ? 0 : RETRAIN_COST;
            
            // Special unit conditions
            if (key === 'knight') {
                const hasKnightFamily = gameState.deck.includes('knight_family') || gameState.inventory.includes('knight_family');
                if (squad.type !== 'swordsman' || !hasKnightFamily) return;
                cost = 30;
            } else if (key === 'holy_knight') {
                if (squad.type !== 'knight' || !gameState.deck.includes('cathedral')) return;
                cost = 70;
            } else if (key === 'ghost_ninja') {
                const hasDojo = gameState.deck.includes('ninjutsu_dojo') || gameState.inventory.includes('ninjutsu_dojo');
                if (squad.type !== 'assassin' || !hasDojo) return;
                cost = 50;
            }

            const costText = (cost === 0) ? '무료' : `${cost}G`;

            const trainBtn = document.createElement('button');
            trainBtn.className = 'squad-dismiss-btn';
            trainBtn.style.cssText = 'color:#cbd5e1; border-color:rgba(255,255,255,0.2); background:transparent; font-size:0.75rem;';
            trainBtn.innerHTML = `${val.icon} ${val.label} (${costText})`;
            trainBtn.title = `${val.label}(으)로 전환 (${costText})`;
            
            trainBtn.addEventListener('click', () => {
                if (gameState.resources.gold < cost) {
                    trainBtn.innerText = '골드 부족!';
                    setTimeout(() => { renderSquads(); }, 800);
                    return;
                }
                gameState.resources.gold -= cost;
                gameState.squads[idx].type = key;
                renderSquads();
                updateResourceUI();
            });
            trainArea.appendChild(trainBtn);
        });

        // Dismiss button
        const dismissBtn = document.createElement('button');
        dismissBtn.className = 'squad-dismiss-btn';
        dismissBtn.innerText = '해산 (+1인구)';
        dismissBtn.addEventListener('click', () => {
            gameState.squads.splice(idx, 1);
            if (gameState.resources.pop < gameState.resources.maxPop) {
                gameState.resources.pop++;
            }
            renderSquads();
            updateResourceUI();
        });

        card.appendChild(icon);
        card.appendChild(typeLabel);
        card.appendChild(hpLabel);
        card.appendChild(toggleTrainBtn);
        card.appendChild(trainArea);
        card.appendChild(dismissBtn);
        container.appendChild(card);
    });
}


// --- Building Effects ---
function updateStaticEffects() {
    // Reset static stats
    let bonusMaxPop = 0;
    
    for (let i = 0; i < 16; i++) {
        if (!gameState.deck[i]) continue;
        const current = gameState.deck[i];
        
        if (current === 'residence') {
            bonusMaxPop += 1;
        } else if (current === 'complex_residence') {
            bonusMaxPop += 2;
        }
    }
    
    // Base max pop is 10, plus bonuses
    gameState.resources.maxPop = 10 + bonusMaxPop;
    
    // Only update UI if we are on map screen to avoid errors before map starts
    if (gameState.screen === 'map') {
        updateResourceUI();
    }
}

// Helper: get adjacent slot indices for a 4x4 grid
function getAdjacentSlots(index) {
    const adj = [];
    const row = Math.floor(index / 4);
    const col = index % 4;
    if (row > 0) adj.push(index - 4); // up
    if (row < 3) adj.push(index + 4); // down
    if (col > 0) adj.push(index - 1); // left
    if (col < 3) adj.push(index + 1); // right
    return adj;
}

function applyTurnEffects() {
    let goldEarned = 0;
    let barracksCount = 0;
    let templeCount = 0;
    let farmPopGain = 0;
    let cathedralCount = 0;
    let shrineCount = 0;
    let knightFamilyCount = 0;
    let ninjutsuDojoCount = 0;
    
    for (let i = 0; i < 16; i++) {
        if (!gameState.deck[i]) continue;
        const current = gameState.deck[i];
        
        if (current === 'market') {
            goldEarned += 3;
            // 인접한 슬롯에 상인 연합이 있는지 확인
            const hasAdjacentGuild = getAdjacentSlots(i).some(adj => gameState.deck[adj] === 'merchant_guild');
            if (hasAdjacentGuild) {
                goldEarned += 7; // 상인 연합 인접 시 추가 +7G (총 10G)
            }
        } else if (current === 'barracks') {
            barracksCount++;
        } else if (current === 'temple') {
            templeCount++;
        } else if (current === 'farm') {
            // Check if any adjacent slot has a residence
            const hasAdjacentResidence = getAdjacentSlots(i).some(adj => gameState.deck[adj] === 'residence');
            farmPopGain += hasAdjacentResidence ? 2 : 1;
        } else if (current === 'cathedral') {
            cathedralCount++;
        } else if (current === 'complex_residence') {
            // 공장 또는 대장간이 인접할 경우 골드 +1
            const hasAdjacentForge = getAdjacentSlots(i).some(adj =>
                gameState.deck[adj] === 'factory' || gameState.deck[adj] === 'blacksmith'
            );
            if (hasAdjacentForge) goldEarned += 1;
        } else if (current === 'shrine') {
            shrineCount++;
        } else if (current === 'knight_family') {
            knightFamilyCount++;
        } else if (current === 'ninjutsu_dojo') {
            ninjutsuDojoCount++;
        }
    }
    
    // 대성당 효과: 사원 1개당 골드 +1
    goldEarned += cathedralCount * templeCount;
    
    // 성소 효과: 대성당 1개당 골드 +2
    goldEarned += shrineCount * cathedralCount * 2;
    
    // 인술도장 효과: 도장 1개당 골드 +3
    goldEarned += ninjutsuDojoCount * 3;
    
    if (goldEarned > 0) {
        gameState.resources.gold += goldEarned;
    }
    
    // Base population increase per node
    if (gameState.resources.pop < gameState.resources.maxPop) {
        gameState.resources.pop++;
    }
    
    // 대성당 효과: 노드당 인구 +1 (대성당 수만큼)
    for (let c = 0; c < cathedralCount; c++) {
        if (gameState.resources.pop < gameState.resources.maxPop) {
            gameState.resources.pop++;
        }
    }
    
    // Farm effect: additional population gain
    for (let f = 0; f < farmPopGain; f++) {
        if (gameState.resources.pop < gameState.resources.maxPop) {
            gameState.resources.pop++;
        }
    }
    
    // Temple & Shrine effect: heal all squads
    const totalHeal = templeCount + (shrineCount * templeCount);
    if (totalHeal > 0) {
        gameState.squads.forEach(sq => {
            sq.hp = Math.min(9, sq.hp + totalHeal);
        });
    }
    
    // Barracks effect: each barracks consumes 1 pop to recruit 1 squad
    for (let b = 0; b < barracksCount; b++) {
        if (gameState.resources.pop > 0 && gameState.squads.length < gameState.resources.maxPop) {
            gameState.resources.pop--;
            gameState.squads.push({
                type: 'trainee', // Default type is trainee (very weak, free to change)
                hp: 9
            });
        }
    }
    
    // Knight Family effect: consumes 2 pop to recruit 2 squads
    for (let k = 0; k < knightFamilyCount; k++) {
        for (let j = 0; j < 2; j++) {
            if (gameState.resources.pop > 0 && gameState.squads.length < gameState.resources.maxPop) {
                gameState.resources.pop--;
                gameState.squads.push({ type: 'trainee', hp: 9 });
            }
        }
    }
}

// --- Map Generation & Navigation ---
function startGame() {
    const placedCount = gameState.deck.filter(b => b !== null).length;
    if (placedCount === 0) {
        alert('최소 1개 이상의 건물을 갑판에 배치해야 출항할 수 있습니다!');
        return;
    }
    
    switchScreen('map');
    generateMap();
    updateResourceUI();
}

function generateMap() {
    const numColumns = 6;
    let nodeIndex = 0;
    gameState.mapNodes = [];
    
    // Generate nodes per column
    for (let c = 0; c < numColumns; c++) {
        // Boss at the last column
        if (c === numColumns - 1) {
            gameState.mapNodes.push({
                id: nodeIndex++, col: c, type: 'boss', x: 100 + c * 150, y: 300, connections: []
            });
            continue;
        }

        const numNodesInCol = (c === 0) ? 2 : Math.floor(Math.random() * 3) + 2; // 2 to 4 nodes
        const types = (c === 0) ? ['event', 'shop'] : ['combat', 'event', 'shop'];
        const ySpacing = 600 / (numNodesInCol + 1);

        for (let r = 0; r < numNodesInCol; r++) {
            const type = types[Math.floor(Math.random() * types.length)];
            gameState.mapNodes.push({
                id: nodeIndex++, col: c, type: type, x: 100 + c * 150, y: ySpacing * (r + 1), connections: []
            });
        }
    }
    
    // Connect nodes left to right
    for (let c = 0; c < numColumns - 1; c++) {
        const currentColNodes = gameState.mapNodes.filter(n => n.col === c);
        const nextColNodes = gameState.mapNodes.filter(n => n.col === c + 1);
        
        currentColNodes.forEach(node => {
            // Randomly connect 1 or 2 nodes to the next column
            const maxConnections = Math.min(nextColNodes.length, Math.floor(Math.random() * 2) + 1);
            const targets = [...nextColNodes].sort(() => 0.5 - Math.random()).slice(0, maxConnections);
            targets.forEach(t => node.connections.push(t.id));
        });
        
        // Ensure all next column nodes have at least one incoming connection
        nextColNodes.forEach(nextNode => {
            const hasIncoming = currentColNodes.some(n => n.connections.includes(nextNode.id));
            if (!hasIncoming) {
                const randomCurrentNode = currentColNodes[Math.floor(Math.random() * currentColNodes.length)];
                randomCurrentNode.connections.push(nextNode.id);
            }
        });
    }
    
    // Initial reachable nodes (column 0)
    gameState.reachableNodes = gameState.mapNodes.filter(n => n.col === 0).map(n => n.id);
    
    renderMap();
}

const nodeIcons = { combat: '⚔️', event: '❓', shop: '💰', boss: '☠️' };

function renderMap() {
    const svg = document.getElementById('route-map');
    const container = document.getElementById('nodes-container');
    
    // Clear
    svg.innerHTML = '';
    container.innerHTML = '';
    
    // Draw lines
    gameState.mapNodes.forEach(node => {
        node.connections.forEach(targetId => {
            const target = gameState.mapNodes.find(n => n.id === targetId);
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', node.x);
            line.setAttribute('y1', node.y);
            line.setAttribute('x2', target.x);
            line.setAttribute('y2', target.y);
            line.setAttribute('stroke', 'rgba(255,255,255,0.2)');
            line.setAttribute('stroke-width', '2');
            svg.appendChild(line);
        });
    });
    
    // Draw Nodes
    gameState.mapNodes.forEach(node => {
        const el = document.createElement('div');
        el.className = `map-node type-${node.type}`;
        el.style.left = `${node.x}px`;
        el.style.top = `${node.y}px`;
        el.innerHTML = nodeIcons[node.type];
        
        if (gameState.currentNodeIndex === node.id) {
            el.classList.add('current');
            el.style.borderColor = 'var(--accent)';
        } else if (gameState.reachableNodes.includes(node.id)) {
            el.classList.add('active');
            el.addEventListener('click', () => visitNode(node.id));
        } else {
            el.classList.add('disabled');
        }
        
        container.appendChild(el);
    });
}

function visitNode(nodeId) {
    const node = gameState.mapNodes.find(n => n.id === nodeId);
    
    // Hidden boss logic
    if (gameState.currentStage >= 3 && node.col > 0 && Math.random() < 0.05) {
        triggerEncounter('hidden_boss_prompt', node);
        return; // wait for user choice
    }

    gameState.currentNodeIndex = nodeId;
    gameState.reachableNodes = node.connections;
    
    applyTurnEffects();
    
    renderMap();
    
    if (node.type === 'combat' || node.type === 'boss') {
        startCombat(node);
    } else {
        triggerEncounter(node.type);
    }
}

// Global Combat Hook
window.onCombatEnd = function(result, nodeType, survivingSquads) {
    // result: true (win), false (loss)
    gameState.squads = survivingSquads || [];
    gameState.resources.pop = gameState.squads.length;
    
    if (result) {
        if (nodeType === 'hidden_boss') {
            gameState.resources.gold += 200; // 4배 보상
            updateResourceUI();
            showHiddenRewardModal();
            return; // map switch is handled after modal
        }

        gameState.resources.gold += 50;
        switchScreen('map');
        updateResourceUI();
        
        if (nodeType === 'boss') {
            if (gameState.currentStage < 10) {
                gameState.currentStage++;
                alert(`스테이지 ${gameState.currentStage - 1} 클리어! 다음 스테이지로 진입합니다.`);
                gameState.currentNodeIndex = -1;
                generateMap();
                updateResourceUI();
            } else {
                alert('최종 보스를 물리쳤습니다! 게임 클리어!');
                location.reload();
            }
        }
    } else {
        alert('전투에서 패배했습니다. 게임 오버!');
        location.reload();
    }
};

function startCombat(node) {
    gameState.combatNode = node;
    // Always close encounter modal before switching to combat
    document.getElementById('encounter-modal').classList.add('hidden');
    switchScreen('combat-screen');
    // Ensure combat.js exposes startCombatScenario globally
    if (window.startCombatScenario) {
        window.startCombatScenario(gameState.squads, gameState.structures, gameState.currentStage, node.type);
    }
}

function triggerEncounter(type, targetNode = null) {
    const modal = document.getElementById('encounter-modal');
    const title = document.getElementById('encounter-title');
    const desc = document.getElementById('encounter-desc');
    const actions = document.getElementById('encounter-actions');
    
    modal.classList.remove('hidden');
    actions.innerHTML = ''; // clear
    
    if (type === 'hidden_boss_prompt') {
        title.innerText = '🚨 히든 노드 등장!';
        desc.innerText = '강력한 군단이 길을 막아섰습니다.\n싸워서 4배의 보상(200G)과 특별한 건물을 얻으시겠습니까?\n(건너뛸 경우 건물 효과 없이 맵만 넘어갑니다)';
        
        const engageBtn = document.createElement('button');
        engageBtn.className = 'btn primary-btn';
        engageBtn.style.backgroundColor = '#ef4444';
        engageBtn.innerText = '전투 돌입 (위험)';
        engageBtn.onclick = () => {
            modal.classList.add('hidden');
            gameState.currentNodeIndex = targetNode.id;
            gameState.reachableNodes = targetNode.connections;
            applyTurnEffects();
            renderMap();
            startCombat({ type: 'hidden_boss' });
        };
        
        const skipBtn = document.createElement('button');
        skipBtn.className = 'btn primary-btn';
        skipBtn.innerText = '건너뛰기';
        skipBtn.onclick = () => {
            modal.classList.add('hidden');
            gameState.currentNodeIndex = targetNode.id;
            gameState.reachableNodes = targetNode.connections;
            renderMap();
        };
        
        actions.appendChild(engageBtn);
        actions.appendChild(skipBtn);
        return; // Don't add default close btn
    }
    
    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn primary-btn';
    closeBtn.innerText = '계속하기';
    closeBtn.onclick = () => {
        modal.classList.add('hidden');
        if (type === 'boss') {
            if (gameState.currentStage < 10) {
                gameState.currentStage++;
                alert(`스테이지 ${gameState.currentStage - 1} 클리어! 다음 스테이지로 진입합니다.`);
                gameState.currentNodeIndex = -1;
                generateMap();
                updateResourceUI();
            } else {
                alert('최종 보스를 물리쳤습니다! 게임 클리어!');
                location.reload();
            }
        }
    };
    
    if (type === 'event') {
        title.innerText = '미지의 이벤트';
        desc.innerText = '버려진 화물을 발견했습니다. (골드 +20)';
        gameState.resources.gold += 20;
    } else if (type === 'shop') {
        title.innerText = '떠돌이 상인';
        desc.innerText = '건물 3개를 전시합니다. 원하는 건물을 구매하세요.';

        const renderShopItems = () => {
            actions.innerHTML = '';
            
            // Pick 3 random distinct buildings
            const buildingKeys = Object.keys(BUILDINGS);
            const shuffled = buildingKeys.sort(() => Math.random() - 0.5).slice(0, 3);

            shuffled.forEach(bId => {
                const b = BUILDINGS[bId];
                const BUILDING_PRICES = { factory: 120, merchant_guild: 120, cathedral: 120, complex_residence: 70, shrine: 70, knight_family: 100, ninjutsu_dojo: 80 };
                const price = BUILDING_PRICES[bId] || 50;

                const itemRow = document.createElement('div');
                itemRow.style.cssText = 'display:flex;align-items:center;gap:10px;margin-bottom:8px;background:rgba(255,255,255,0.05);border-radius:8px;padding:8px 12px;';

                const bIcon = document.createElement('span');
                bIcon.style.fontSize = '1.5rem';
                bIcon.innerText = b.icon;

                const bInfo = document.createElement('div');
                bInfo.style.cssText = 'flex:1;text-align:left;';
                bInfo.innerHTML = `<strong>${b.name}</strong><br><span style="font-size:0.75rem;color:#94a3b8;">${b.desc || ''}</span>`;

                const buyBtn = document.createElement('button');
                buyBtn.className = 'btn small-btn';
                buyBtn.style.cssText = 'background:rgba(59,130,246,0.3);border-color:#3b82f6;white-space:nowrap;';
                buyBtn.innerHTML = `💰 ${price}G`;
                buyBtn.addEventListener('click', () => {
                    if (gameState.resources.gold >= price) {
                        gameState.resources.gold -= price;
                        gameState.inventory.push(bId);
                        buyBtn.disabled = true;
                        buyBtn.innerText = '구매 완료 ✓';
                        buyBtn.style.background = 'rgba(16,185,129,0.3)';
                        buyBtn.style.borderColor = '#10b981';
                        updateResourceUI();
                        renderInventory(); // 보유 건물 즉시 업데이트
                        renderDeck();      // 갑판 즉시 업데이트
                    } else {
                        buyBtn.innerText = '골드 부족!';
                        setTimeout(() => { buyBtn.innerHTML = `💰 ${price}G`; buyBtn.disabled = false; }, 1000);
                    }
                });

                itemRow.appendChild(bIcon);
                itemRow.appendChild(bInfo);
                itemRow.appendChild(buyBtn);
                actions.appendChild(itemRow);
            });

            // Reroll button
            const rerollBtn = document.createElement('button');
            rerollBtn.className = 'btn primary-btn';
            rerollBtn.style.cssText = 'background:#f59e0b; border-color:#d97706; margin-top:10px; margin-bottom:10px; width: 100%;';
            const rerollCost = 10;
            rerollBtn.innerHTML = `🔄 상품 리롤 (💰 ${rerollCost}G)`;
            rerollBtn.onclick = () => {
                if (gameState.resources.gold >= rerollCost) {
                    gameState.resources.gold -= rerollCost;
                    updateResourceUI();
                    renderShopItems();
                } else {
                    rerollBtn.innerText = '골드 부족!';
                    setTimeout(() => { rerollBtn.innerHTML = `🔄 상품 리롤 (💰 ${rerollCost}G)`; }, 1000);
                }
            };
            actions.appendChild(rerollBtn);
            
            // Re-append close button
            actions.appendChild(closeBtn);
        };

        renderShopItems();
        updateResourceUI();
        return; // Early return to avoid appending closeBtn twice
    }
    
    updateResourceUI();
    actions.appendChild(closeBtn);
}

function updateResourceUI() {
    document.getElementById('res-stage').innerText = gameState.currentStage;
    document.getElementById('res-gold').innerText = gameState.resources.gold;
    document.getElementById('res-pop').innerText = `${gameState.resources.pop}/${gameState.resources.maxPop}`;
    document.getElementById('res-power').innerText = gameState.resources.power;
}

function showHiddenRewardModal() {
    const modal = document.getElementById('hidden-reward-modal');
    const optionsContainer = document.getElementById('hidden-reward-options');
    modal.classList.remove('hidden');
    optionsContainer.innerHTML = '';

    const buildingKeys = Object.keys(BUILDINGS);
    const shuffled = buildingKeys.sort(() => Math.random() - 0.5).slice(0, 3);
    
    shuffled.forEach(key => {
        const b = BUILDINGS[key];
        const btn = document.createElement('div');
        btn.className = 'shop-item';
        btn.style.cssText = 'width: 120px; text-align: center; cursor: pointer; padding: 10px; border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; background: rgba(255,255,255,0.05); transition: background 0.2s;';
        btn.innerHTML = `<div style="font-size:2rem;margin-bottom:10px;">${b.icon}</div><div style="font-weight:bold;">${b.name}</div><div style="font-size:0.75rem; color:#94a3b8; margin-top:5px;">${b.desc || ''}</div>`;
        btn.onmouseover = () => btn.style.background = 'rgba(255,255,255,0.15)';
        btn.onmouseleave = () => btn.style.background = 'rgba(255,255,255,0.05)';
        btn.onclick = () => {
            gameState.inventory.push(key);
            if (typeof renderInventory === 'function') {
                renderInventory();
            }
            modal.classList.add('hidden');
            switchScreen('map');
        };
        optionsContainer.appendChild(btn);
    });
}

// Start
init();
