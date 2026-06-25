// combat.js
const canvas = document.getElementById('combat-canvas');
const ctx = canvas.getContext('2d');

let combatAnimFrame;
let mySquads = [];
let enemySquads = [];
let reserveSquads = []; // Squads not yet deployed
let combatStructures = []; // Barricades etc.
let spawnPoints = []; // {x, y}
let isCombatActive = false;
let isAutoBattle = false;   // Auto-Battle toggle
let currentNodeType = '';
let selectedSquads = [];
let isDragging = false;
let dragStart = {x: 0, y: 0};
let dragEnd = {x: 0, y: 0};

// ─── RTS Controls: document-level to bypass z-index overlay issues ───────────
document.addEventListener('contextmenu', e => {
    if (!isCombatActive) return;
    e.preventDefault();
});

document.addEventListener('mousedown', (e) => {
    if (!isCombatActive) return;
    // Only act when clicking inside the canvas area
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (mx < 0 || mx > rect.width || my < 0 || my > rect.height) return;

    if (e.button === 0) { // Left click/drag → select
        isDragging = true;
        dragStart = {x: mx, y: my};
        dragEnd   = {x: mx, y: my};
    } else if (e.button === 2) { // Right click → command
        if (selectedSquads.length === 0) return;

        // Check if clicked on an enemy unit
        let targetEnemy = null;
        for (const sq of enemySquads) {
            const dx = sq.x - mx;
            const dy = sq.y - my;
            if (Math.sqrt(dx * dx + dy * dy) < 30) {
                targetEnemy = sq;
                break;
            }
        }

        // Issue command to all selected squads with slight spread
        selectedSquads.forEach((sq) => {
            if (targetEnemy) {
                sq.command = { type: 'attack', target: targetEnemy };
            } else {
                const offsetX = (Math.random() - 0.5) * 50;
                const offsetY = (Math.random() - 0.5) * 50;
                sq.command = { type: 'move', x: mx + offsetX, y: my + offsetY };
            }
        });
    }
});

document.addEventListener('mousemove', (e) => {
    if (!isCombatActive || !isDragging) return;
    const rect = canvas.getBoundingClientRect();
    dragEnd = { x: e.clientX - rect.left, y: e.clientY - rect.top };
});

document.addEventListener('mouseup', (e) => {
    if (!isCombatActive) return;
    if (e.button === 0 && isDragging) {
        isDragging = false;

        const minX = Math.min(dragStart.x, dragEnd.x);
        const maxX = Math.max(dragStart.x, dragEnd.x);
        const minY = Math.min(dragStart.y, dragEnd.y);
        const maxY = Math.max(dragStart.y, dragEnd.y);

        // Single click: drag distance < 8px
        const isClick = (maxX - minX) < 8 && (maxY - minY) < 8;

        // Remove dead squads from selection
        selectedSquads = selectedSquads.filter(s => s.hp > 0);

        const newSel = [];
        for (const sq of mySquads) {
            if (isClick) {
                const dx = sq.x - dragEnd.x;
                const dy = sq.y - dragEnd.y;
                if (Math.sqrt(dx * dx + dy * dy) < 35) {
                    newSel.push(sq);
                    break; // single click → one unit
                }
            } else {
                if (sq.x >= minX && sq.x <= maxX && sq.y >= minY && sq.y <= maxY) {
                    newSel.push(sq);
                }
            }
        }
        selectedSquads = newSel;
    }
});

const SQUAD_ICONS = {
    swordsman: '🗡️',
    archer: '🏹',
    pikeman: '🛡️',
    assassin: '🥷',
    trainee: '🧑‍🦲',
    line_infantry: '💂',
    cavalry: '🐎',
    knight: '⚜️',
    holy_knight: '✝️',
    ghost_ninja: '👺'
};

const COMBAT_STATS = {
    swordsman:     { speed: 1.5, range: 40, atkDelay: 50, damage: 1.0, defMult: 1.0 }, // 밸런스형
    archer:        { speed: 1.2, range: 250, atkDelay: 80, damage: 2.0, defMult: 1.5 }, // 원거리 딜러 (피해 50% 더 받음)
    pikeman:       { speed: 0.8, range: 60, atkDelay: 90, damage: 1.5, defMult: 0.6 },  // 탱커형 (피해 40% 덜 받음)
    assassin:      { speed: 2.0, range: 30, atkDelay: 40, damage: 2.5, defMult: 1.2 },  // 암살자 (매우 빠름, 은신, 데미지 강함)
    trainee:       { speed: 1.0, range: 30, atkDelay: 100, damage: 0.3, defMult: 2.0 }, // 훈련병 (매우 약함)
    line_infantry: { speed: 1.0, range: 280, atkDelay: 150, damage: 4.0, defMult: 1.2 },// 전열보병 (매우 강한 한방, 느린 공속, 긴 사거리)
    cavalry:       { speed: 2.5, range: 40, atkDelay: 60, damage: 1.5, defMult: 0.8 },  // 기병대 (최고 속도, 무적 돌격, 튼튼함)
    knight:        { speed: 1.8, range: 45, atkDelay: 50, damage: 1.8, defMult: 0.7 },  // 기사단 (검사 상위호환, 빠르고 튼튼함)
    holy_knight:   { speed: 1.6, range: 45, atkDelay: 45, damage: 3.0, defMult: 0.5 },  // 성전기사단 (매우 단단하고 파괴적임)
    ghost_ninja:   { speed: 2.5, range: 35, atkDelay: 35, damage: 3.2, defMult: 1.5 }   // 귀신닌자 (은신, 빠름, 암살자보다 강하지만 스탯 하향 조정됨)
};

class Squad {
    constructor(side, type, hp, x, y) {
        this.side = side;
        this.type = type;
        this.hp = hp; // 1 ~ 9
        this.x = x;
        this.y = y;
        this.stats = COMBAT_STATS[type];
        this.cooldown = 0;
        this.target = null;
        this.command = null; // { type: 'move'|'attack', ... }
        this.stealthTimer = 0; // 은신 타이머 (600프레임 = 10초)
        this.hasMoved = false; // 처음 이동 여부 체크
    }

    attackTarget(target) {
        const defMult = target.stats ? target.stats.defMult : 1;
        let finalDamage = this.stats.damage;
        
        // 은신 중 공격 시 (암살자) 또는 기병대의 첫 돌격 타격 시 3배 피해
        if (this.stealthTimer > 0) {
            finalDamage *= 3.0;
            this.stealthTimer = 0; // 공격 시 은신 해제
        } else if (this.type === 'cavalry' && !this.firstStrikeUsed) {
            finalDamage *= 3.0;
        }

        this.firstStrikeUsed = true; // 첫 공격 판정 소모

        target.hp -= finalDamage * defMult;
        this.cooldown = this.stats.atkDelay;
    }

    update(enemies) {
        if (this.hp <= 0) return;
        if (this.cooldown > 0) this.cooldown--;
        if (this.stealthTimer > 0) this.stealthTimer--;
        
        const oldX = this.x;
        const oldY = this.y;

        // Find closest enemy for auto-attack logic
        let minDistToAny = Infinity;
        let closestEnemy = null;
        for (const e of enemies) {
            if (e.hp <= 0) continue;
            // 암살자 은신 상태면 타겟팅 안됨 (공격도 무시됨)
            if (e.stealthTimer > 0) continue;
            
            const dx = e.x - this.x;
            const dy = e.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < minDistToAny) {
                minDistToAny = dist;
                closestEnemy = e;
            }
        }
        
        // Also consider barricades/structures as enemies if they are blocking the way
        // For simplicity, enemies will attack barricades if they are closer than player units
        if (this.side === 'enemy') {
            for (const s of combatStructures) {
                if (s.hp <= 0) continue;
                const dx = s.x - this.x;
                const dy = s.y - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < minDistToAny) {
                    minDistToAny = dist;
                    closestEnemy = s;
                }
            }
        }

        // Process Command
        if (this.side === 'enemy') {
            // ── Enemy AI: chase & attack closest player unit ──────────────────
            this.target = closestEnemy;
            if (this.target) {
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > this.stats.range) {
                    this.x += (dx / dist) * this.stats.speed;
                    this.y += (dy / dist) * this.stats.speed;
                } else if (this.cooldown <= 0) {
                    this.attackTarget(this.target);
                }
            }
        } else if (isAutoBattle) {
            // ── Auto-Battle: player chases nearest enemy automatically ────────
            this.command = null; // discard manual commands while in auto mode
            this.target = closestEnemy;
            if (this.target) {
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > this.stats.range) {
                    this.x += (dx / dist) * this.stats.speed;
                    this.y += (dy / dist) * this.stats.speed;
                } else if (this.cooldown <= 0) {
                    this.attackTarget(this.target);
                }
            }
        } else if (this.command) {
            // ── Manual command ────────────────────────────────────────────────
            if (this.command.type === 'move') {
                const dx = this.command.x - this.x;
                const dy = this.command.y - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > 5) {
                    this.x += (dx / dist) * this.stats.speed;
                    this.y += (dy / dist) * this.stats.speed;
                } else {
                    this.command = null;
                }
                // Auto-attack opportunistically while moving
                if (closestEnemy && minDistToAny <= this.stats.range && this.cooldown <= 0) {
                    this.attackTarget(closestEnemy);
                }
            } else if (this.command.type === 'attack') {
                const target = this.command.target;
                if (target.hp <= 0) {
                    this.command = null;
                } else {
                    const dx = target.x - this.x;
                    const dy = target.y - this.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist > this.stats.range) {
                        this.x += (dx / dist) * this.stats.speed;
                        this.y += (dy / dist) * this.stats.speed;
                    } else if (this.cooldown <= 0) {
                        this.attackTarget(target);
                    }
                }
            }
        } else {
            // ── Idle: hold position, auto-attack if enemy enters range ────────
            this.target = closestEnemy;
            if (this.target && minDistToAny <= this.stats.range && this.cooldown <= 0) {
                this.attackTarget(this.target);
            }
        }
        
        // 처음 이동 시 10초 무적 은신 발동 (암살자, 귀신닌자 한정)
        if (!this.hasMoved && (this.x !== oldX || this.y !== oldY)) {
            this.hasMoved = true;
            if (this.type === 'assassin' || this.type === 'ghost_ninja') {
                this.stealthTimer = 600; // 약 10초 무적 은신
            }
        }
    }

    draw(ctx) {
        if (this.hp <= 0) return;

        ctx.save();
        if (this.stealthTimer > 0) {
            ctx.globalAlpha = 0.5;
        }

        const color = this.side === 'player' ? '#3b82f6' : '#ef4444';
        
        // Highlight if selected
        if (selectedSquads.includes(this)) {
            ctx.fillStyle = 'rgba(16, 185, 129, 0.3)';
            ctx.beginPath();
            ctx.arc(this.x, this.y, 35, 0, Math.PI * 2);
            ctx.fill();
        }

        // Draw Flag Bearer
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#fff';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(SQUAD_ICONS[this.type], this.x, this.y);

        // Draw Followers (hp - 1)
        const followers = this.hp - 1;
        const radius = 30;
        for (let i = 0; i < followers; i++) {
            const angle = (Math.PI * 2 / 8) * i;
            const fx = this.x + Math.cos(angle) * radius;
            const fy = this.y + Math.sin(angle) * radius;
            
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(fx, fy, 6, 0, Math.PI * 2);
            ctx.fill();
        }
        
        // Draw HP bar
        ctx.fillStyle = '#000';
        ctx.fillRect(this.x - 20, this.y - 25, 40, 5);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(this.x - 20, this.y - 25, (this.hp / 9) * 40, 5);

        // Auto-battle indicator: small bolt icon above unit
        if (isAutoBattle && this.side === 'player') {
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('⚡', this.x, this.y - 38);
        }

        ctx.restore();
    }
}

class CombatStructure {
    constructor(type, hp, x, y) {
        this.type = type;
        this.hp = hp;
        this.maxHp = hp;
        this.x = x;
        this.y = y;
        this.radius = 35;
    }

    update(enemies) {
        if (this.hp <= 0) return;
        
        if (this.type === 'spike') {
            // 스파이크: 근접한 적들에게 초당 5 데미지 (약 60프레임 = 초당 60회 update 가정 -> 회당 5/60)
            const damagePerTick = 5 / 60;
            enemies.forEach(e => {
                if (e.hp <= 0) return;
                const dx = e.x - this.x;
                const dy = e.y - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist <= 50) {
                    e.hp -= damagePerTick;
                }
            });
        } else if (this.type === 'trap') {
            // 덫: 접근(거리 30) 시 발동, 반경 50 내 모든 적에게 100 피해 후 파괴
            let triggered = false;
            for (const e of enemies) {
                if (e.hp <= 0) continue;
                const dx = e.x - this.x;
                const dy = e.y - this.y;
                if (Math.sqrt(dx * dx + dy * dy) <= 30) {
                    triggered = true;
                    break;
                }
            }
            if (triggered) {
                enemies.forEach(e => {
                    if (e.hp <= 0) return;
                    const dx = e.x - this.x;
                    const dy = e.y - this.y;
                    if (Math.sqrt(dx * dx + dy * dy) <= 50) {
                        e.hp -= 100; // 엄청난 데미지
                    }
                });
                this.hp = 0; // 파괴
            }
        }
    }

    draw(ctx) {
        if (this.hp <= 0) return;
        
        let color = '#f59e0b';
        let icon = '🚧';
        let strokeColor = '#fff';
        let thick = false;

        if (this.type === 'spawn') {
            color = 'rgba(59, 130, 246, 0.4)';
            strokeColor = '#3b82f6';
            icon = '🚩';
        } else if (this.type === 'heavy_barricade') {
            color = '#94a3b8';
            icon = '🧱';
            thick = true;
        } else if (this.type === 'spike') {
            color = 'rgba(239, 68, 68, 0.3)';
            strokeColor = '#ef4444';
            icon = '🪡';
        } else if (this.type === 'trap') {
            color = 'rgba(167, 139, 250, 0.3)';
            strokeColor = '#a78bfa';
            icon = '🪤';
        }

        ctx.fillStyle = color;
        ctx.fillRect(this.x - 20, this.y - 20, 40, 40);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = thick ? 4 : 2;
        
        if (this.type === 'spawn') {
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(this.x - 20, this.y - 20, 40, 40);
            ctx.setLineDash([]);
        } else {
            ctx.strokeRect(this.x - 20, this.y - 20, 40, 40);
        }

        ctx.fillStyle = '#fff';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(icon, this.x, this.y);

        // Draw HP bar
        ctx.fillStyle = '#000';
        ctx.fillRect(this.x - 20, this.y - 30, 40, 5);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(this.x - 20, this.y - 30, (this.hp / this.maxHp) * 40, 5);
    }
}

window.startCombatScenario = function(playerSquadsData, deckStructuresData, stage, nodeType) {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    currentNodeType = nodeType;

    mySquads = [];
    enemySquads = [];
    combatStructures = [];
    spawnPoints = [];

    // Parse Deck Grid to create structures and spawn points (4x6 mapped to left side)
    const startX = 80;
    const startY = 100;
    const spacing = 90;

    for(let i=0; i<24; i++) {
        if (!deckStructuresData[i]) continue;
        const col = i % 4;
        const row = Math.floor(i / 4);
        const px = startX + col * spacing;
        const py = startY + row * spacing;

        if (deckStructuresData[i] === 'spawn') {
            combatStructures.push(new CombatStructure('spawn', 20, px, py));
        } else if (deckStructuresData[i] === 'barricade') {
            combatStructures.push(new CombatStructure('barricade', 50, px, py));
        } else if (deckStructuresData[i] === 'heavy_barricade') {
            combatStructures.push(new CombatStructure('heavy_barricade', 150, px, py));
        } else if (deckStructuresData[i] === 'spike') {
            combatStructures.push(new CombatStructure('spike', 50, px, py));
        } else if (deckStructuresData[i] === 'trap') {
            combatStructures.push(new CombatStructure('trap', 10, px, py));
        }
    }

    // Default spawn point if none placed
    const hasSpawn = combatStructures.some(s => s.type === 'spawn');
    if (!hasSpawn) {
        combatStructures.push(new CombatStructure('spawn', 20, 100, canvas.height / 2));
    }

    // Reserve Squads for manual deployment
    reserveSquads = playerSquadsData.map(sq => ({...sq}));
    renderDeploymentUI();

    // Initialize Enemy Squads (right side) based on stage
    let enemyCount = stage; // 1층: 1명, 2층: 2명, 3층: 3명...
    if (stage >= 3) {
        // 3층부터는 적 물량이 급격히 증가 (3층: +3, 4층: +6, 5층: +9)
        enemyCount += (stage - 2) * 3;
    }
    if (nodeType === 'boss') enemyCount += 2; // 1층 보스: 1+2=3명, 2층 보스: 2+2=4명
    if (nodeType === 'hidden_boss') enemyCount = (stage * 3) + 15; // Hidden boss has extreme amount of enemies
    
    const types = ['swordsman', 'archer', 'pikeman', 'assassin', 'line_infantry'];
    for (let i = 0; i < enemyCount; i++) {
        const type = types[Math.floor(Math.random() * types.length)];
        enemySquads.push(new Squad('enemy', type, 9, canvas.width - 200 - (Math.random() * 100), 100 + i * 80));
    }

    isCombatActive = true;
    isAutoBattle = false;    // always start in manual mode
    selectedSquads = []; // reset selection
    isDragging = false;

    // Wire up the Auto-Battle toggle button
    const autoBtn = document.getElementById('btn-auto-battle');
    if (autoBtn) {
        autoBtn.onclick = () => {
            isAutoBattle = !isAutoBattle;
            // Clear all manual commands when entering auto mode
            if (isAutoBattle) mySquads.forEach(s => s.command = null);
            updateTopUI();
        };
    }

    updateTopUI();
    combatLoop();
};

function combatLoop() {
    if (!isCombatActive) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Filter out dead
    mySquads = mySquads.filter(s => s.hp > 0);
    enemySquads = enemySquads.filter(s => s.hp > 0);
    combatStructures = combatStructures.filter(s => s.hp > 0);

    updateTopUI();

    // Check Win/Loss (Only lose if no squads left on field AND no reserve squads, or spawn destroyed)
    const hasSpawn = combatStructures.some(s => s.type === 'spawn');
    if (!hasSpawn) {
        endCombat(false, '출전 위치가 파괴되었습니다.');
        return;
    } else if (enemySquads.length === 0) {
        endCombat(true);
        return;
    } else if (mySquads.length === 0 && reserveSquads.length === 0) {
        endCombat(false, '아군 부대가 전멸했습니다.');
        return;
    }

    // Update
    mySquads.forEach(s => s.update(enemySquads));
    enemySquads.forEach(s => s.update(mySquads));
    combatStructures.forEach(s => {
        if (s.update) s.update(enemySquads);
    });

    // Separation (Scatter to prevent overlap)
    const applySeparation = (squads) => {
        for (let i = 0; i < squads.length; i++) {
            for (let j = i + 1; j < squads.length; j++) {
                const dx = squads[i].x - squads[j].x;
                const dy = squads[i].y - squads[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 40 && dist > 0) { // 40 is min separation radius
                    const pushX = (dx / dist) * 1.5;
                    const pushY = (dy / dist) * 1.5;
                    squads[i].x += pushX;
                    squads[i].y += pushY;
                    squads[j].x -= pushX;
                    squads[j].y -= pushY;
                }
            }
        }
    };
    applySeparation(mySquads);
    applySeparation(enemySquads);

    // Draw
    combatStructures.forEach(s => s.draw(ctx));
    mySquads.forEach(s => s.draw(ctx));
    enemySquads.forEach(s => s.draw(ctx));

    // Draw Drag Box
    if (isDragging) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.8)';
        ctx.lineWidth = 1;
        const w = dragEnd.x - dragStart.x;
        const h = dragEnd.y - dragStart.y;
        ctx.fillRect(dragStart.x, dragStart.y, w, h);
        ctx.strokeRect(dragStart.x, dragStart.y, w, h);
    }

    combatAnimFrame = requestAnimationFrame(combatLoop);
}

function updateTopUI() {
    document.getElementById('combat-my-squads').innerText = mySquads.length;
    document.getElementById('combat-enemy-squads').innerText = enemySquads.length;

    // Update auto-battle button appearance
    const autoBtn = document.getElementById('btn-auto-battle');
    if (autoBtn) {
        if (isAutoBattle) {
            autoBtn.textContent = '⚡ 자동전투 ON';
            autoBtn.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
            autoBtn.style.boxShadow = '0 0 12px rgba(245,158,11,0.5)';
            autoBtn.style.color = '#fff';
        } else {
            autoBtn.textContent = '⚡ 자동전투 OFF';
            autoBtn.style.background = 'rgba(255,255,255,0.08)';
            autoBtn.style.boxShadow = 'none';
            autoBtn.style.color = '#94a3b8';
        }
    }
}

function endCombat(isWin, customMsg) {
    isCombatActive = false;
    cancelAnimationFrame(combatAnimFrame);

    const modal = document.getElementById('combat-result-modal');
    const title = document.getElementById('combat-result-title');
    const desc = document.getElementById('combat-result-desc');
    
    modal.classList.remove('hidden');
    
    if (isWin) {
        title.innerText = '전투 승리!';
        title.style.color = '#10b981';
        desc.innerText = '적 부대를 모두 섬멸했습니다.';
    } else {
        title.innerText = '전투 패배...';
        title.style.color = '#ef4444';
        desc.innerText = customMsg || '전투에서 패배했습니다.';
    }

    const btn = document.getElementById('btn-combat-continue');
    btn.onclick = () => {
        modal.classList.add('hidden');
        if (window.onCombatEnd) {
            // Include reserve squads in surviving squads
            const surviving = mySquads.map(s => ({ type: s.type, hp: s.hp }));
            const reserves = reserveSquads.map(s => ({ type: s.type, hp: s.hp }));
            window.onCombatEnd(isWin, currentNodeType, surviving.concat(reserves));
        }
    };
}

function deploySquad(sq, idx) {
    const activeSpawns = combatStructures.filter(s => s.type === 'spawn' && s.hp > 0);
    if (activeSpawns.length === 0) return false;
    const sp = activeSpawns[Math.floor(Math.random() * activeSpawns.length)];
    const offsetX = (Math.random() - 0.5) * 40;
    const offsetY = (Math.random() - 0.5) * 40;
    const newSquad = new Squad('player', sq.type, sq.hp, sp.x + offsetX, sp.y + offsetY);
    mySquads.push(newSquad);
    return true;
}

function renderDeploymentUI() {
    const container = document.getElementById('combat-deployment-ui');
    if (!container) return;
    container.innerHTML = '';
    
    if (reserveSquads.length === 0) {
        container.innerHTML = '<span style="color:#94a3b8; font-size:0.9rem;">배치할 부대가 없습니다</span>';
        return;
    }

    // 전원 출전 버튼
    const deployAllBtn = document.createElement('button');
    deployAllBtn.className = 'btn';
    deployAllBtn.style.cssText = 'display:flex; flex-direction:column; align-items:center; padding:5px 14px; background:rgba(239,68,68,0.25); border:1px solid rgba(239,68,68,0.6); border-radius:8px; cursor:pointer; min-width:70px; font-weight:bold; color:#fca5a5;';
    deployAllBtn.innerHTML = `<span style="font-size:1.2rem;">⚔️</span><span style="font-size:0.7rem;">전원 출전</span>`;
    deployAllBtn.onclick = () => {
        const activeSpawns = combatStructures.filter(s => s.type === 'spawn' && s.hp > 0);
        if (activeSpawns.length === 0) {
            alert("모든 출전 위치가 파괴되었습니다!");
            return;
        }
        // 대기 중인 모든 부대 한번에 출전
        const toDepoly = [...reserveSquads];
        reserveSquads.length = 0;
        toDepoly.forEach(sq => {
            const sp = activeSpawns[Math.floor(Math.random() * activeSpawns.length)];
            const offsetX = (Math.random() - 0.5) * 60;
            const offsetY = (Math.random() - 0.5) * 60;
            mySquads.push(new Squad('player', sq.type, sq.hp, sp.x + offsetX, sp.y + offsetY));
        });
        renderDeploymentUI();
        updateTopUI();
    };
    container.appendChild(deployAllBtn);

    // 구분선
    const sep = document.createElement('div');
    sep.style.cssText = 'width:1px; height:40px; background:rgba(255,255,255,0.2); margin:0 4px;';
    container.appendChild(sep);

    reserveSquads.forEach((sq, idx) => {
        const btn = document.createElement('button');
        btn.className = 'btn';
        btn.style.cssText = 'display:flex; flex-direction:column; align-items:center; padding:5px 10px; background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); border-radius:8px; cursor:pointer; min-width:60px;';
        btn.innerHTML = `<span style="font-size:1.5rem;">${SQUAD_ICONS[sq.type]}</span><span style="font-size:0.7rem; color:#fff;">HP ${sq.hp}</span>`;
        
        btn.onclick = () => {
            if (!deploySquad(sq, idx)) {
                alert("모든 출전 위치가 파괴되었습니다! 부대를 배치할 수 없습니다.");
                return;
            }
            reserveSquads.splice(idx, 1);
            renderDeploymentUI();
            updateTopUI();
        };

        container.appendChild(btn);
    });
}
