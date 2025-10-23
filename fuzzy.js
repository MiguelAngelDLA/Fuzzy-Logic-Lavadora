
function triangularMF(x, a, b, c) {
    if (x <= a || x >= c) return 0;
    if (x === b) return 1;
    if (x > a && x < b) return (x - a) / (b - a);
    return (c - x) / (c - b);
}

function trapezoidalMF(x, a, b, c, d) {
    if (x <= a || x >= d) return 0;
    if (x >= b && x <= c) return 1;
    if (x > a && x < b) return (x - a) / (b - a);
    return (d - x) / (d - c);
}

const U_ENTRADA = { min: 0, max: 10 }; 
const U_TIEMPO = { min: 15, max: 75 }; 

// MFs de ENTRADA
const suciedadMF = {
    baja: (x) => triangularMF(x, 0, 0, 5),
    media: (x) => triangularMF(x, 0, 5, 10),
    alta: (x) => triangularMF(x, 5, 10, 10)
};

const grasaMF = {
    baja: (x) => trapezoidalMF(x, 0, 0, 3, 6),
    alta: (x) => trapezoidalMF(x, 4, 7, 10, 10)
};

const cargaMF = {
    pequeña: (x) => triangularMF(x, 0, 0, 5),
    mediana: (x) => triangularMF(x, 0, 5, 10),
    grande: (x) => triangularMF(x, 5, 10, 10)
};

const tiempoMF = {
    muy_corto: (x) => triangularMF(x, 15, 15, 25), 
    corto: (x) => triangularMF(x, 20, 30, 40),
    medio: (x) => triangularMF(x, 35, 45, 55),
    largo: (x) => trapezoidalMF(x, 50, 60, 75, 75)
};

const T_MUY_CORTO = 20;
const T_CORTO = 35;
const T_MEDIO = 50;
const T_LARGO = 70;


function fuzzify(inputs) {
    const { suciedad, grasa, carga } = inputs;
    return {
        suciedad_baja: suciedadMF.baja(suciedad),
        suciedad_media: suciedadMF.media(suciedad),
        suciedad_alta: suciedadMF.alta(suciedad),
        grasa_baja: grasaMF.baja(grasa),
        grasa_alta: grasaMF.alta(grasa),
        carga_pequeña: cargaMF.pequeña(carga),
        carga_mediana: cargaMF.mediana(carga),
        carga_grande: cargaMF.grande(carga)
    };
}

// Regla 1: SI tejido es 'Delicado' ENTONCES tiempo es 'Muy Corto'
// Regla 2: SI (grasa es 'Alta' O suciedad es 'Alta') Y tejido es 'Resistente' ENTONCES tiempo es 'Largo'
// Regla 3: SI (grasa es 'Alta' O suciedad es 'Alta') Y tejido es 'Normal' ENTONCES tiempo es 'Largo'
// Regla 4: SI suciedad es 'Media' Y carga es 'Mediana' Y (tejido 'Normal' O 'Resistente') ENTONCES tiempo es 'Medio'
// Regla 5: SI suciedad es 'Baja' Y carga es 'Pequeña' Y (tejido 'Normal' O 'Resistente') ENTONCES tiempo es 'Corto'

function applyRules(grades, crispTejido) {
    const T_DELICADO = crispTejido === 'delicado' ? 1.0 : 0.0;
    const T_NORMAL = crispTejido === 'normal' ? 1.0 : 0.0;
    const T_RESISTENTE = crispTejido === 'resistente' ? 1.0 : 0.0;
    
    const NO_DELICADO = 1.0 - T_DELICADO;

    const R1_f = T_DELICADO;
    const R2_f = Math.min(Math.max(grades.grasa_alta, grades.suciedad_alta), T_RESISTENTE) * NO_DELICADO;
    const R3_f = Math.min(Math.max(grades.grasa_alta, grades.suciedad_alta), T_NORMAL) * NO_DELICADO;
    const R4_f = Math.min(grades.suciedad_media, grades.carga_mediana, T_NORMAL) * NO_DELICADO;
    const R5_f = Math.min(grades.suciedad_baja, grades.carga_pequeña, T_NORMAL) * NO_DELICADO;

    const R_DEFAULT_f = 0.1 * NO_DELICADO; 

    const f_largo = Math.max(R2_f, R3_f);
    
    return [
        { name: "R1 (Delicado)", strength: R1_f, mamdani_mf: tiempoMF.muy_corto, sugeno_val: T_MUY_CORTO },
        { name: "R2/R3 (Sucio/Graso)", strength: f_largo, mamdani_mf: tiempoMF.largo, sugeno_val: T_LARGO },
        { name: "R4 (Medio)", strength: R4_f, mamdani_mf: tiempoMF.medio, sugeno_val: T_MEDIO },
        { name: "R5 (Poco)", strength: R5_f, mamdani_mf: tiempoMF.corto, sugeno_val: T_CORTO },
        { name: "R_Def (Normal)", strength: R_DEFAULT_f, mamdani_mf: tiempoMF.medio, sugeno_val: T_MEDIO }
    ];
}

function defuzzify_mamdani(ruleStrengths) {
    const samples = 100;
    const step = (U_TIEMPO.max - U_TIEMPO.min) / samples;
    let numerator = 0;
    let denominator = 0;

    const getAggregatedValue = (x) => {
        let aggregatedValue = 0;
        for (const rule of ruleStrengths) {
            const clipped_value = Math.min(rule.mamdani_mf(x), rule.strength);
            aggregatedValue = Math.max(aggregatedValue, clipped_value);
        }
        return aggregatedValue;
    };

    for (let x = U_TIEMPO.min; x <= U_TIEMPO.max; x += step) {
        const mu = getAggregatedValue(x);
        numerator += x * mu;
        denominator += mu;
    }
    
    const crispResult = (denominator === 0) ? U_TIEMPO.min : (numerator / denominator);
    return { crispResult, aggregatedShapeFunc: getAggregatedValue };
}

function defuzzify_sugeno(ruleStrengths) {
    let numerator = 0;   
    let denominator = 0;

    for (const rule of ruleStrengths) {
        numerator += rule.strength * rule.sugeno_val;
        denominator += rule.strength;
    }

    const crispResult = (denominator === 0) ? U_TIEMPO.min : (numerator / denominator);
    return { crispResult };
}

const sliderSuciedad = document.getElementById('sliderSuciedad');
const labelSuciedad = document.getElementById('labelSuciedad');
const sliderGrasa = document.getElementById('sliderGrasa');
const labelGrasa = document.getElementById('labelGrasa');
const sliderCarga = document.getElementById('sliderCarga');
const labelCarga = document.getElementById('labelCarga');
const selectTejido = document.getElementById('selectTejido');
const radioButtonsFIS = document.querySelectorAll('input[name="fis"]');
const resultadoTiempo = document.getElementById('resultadoTiempo');
const canvasMFs = document.getElementById('canvasMFs');
const ctxMFs = canvasMFs.getContext('2d');
const canvasSalida = document.getElementById('canvasSalida');
const ctxSalida = canvasSalida.getContext('2d');
const ruleVizDiv = document.getElementById('ruleViz');

function drawMF(ctx, universe, mf, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const w = ctx.canvas.width, h = ctx.canvas.height;
    for (let x_val = universe.min; x_val <= universe.max; x_val += 0.1) {
        const mu = mf(x_val);
        const x_pos = (x_val - universe.min) / (universe.max - universe.min) * w;
        const y_pos = (1 - mu) * (h - 10);
        if (x_val === universe.min) ctx.moveTo(x_pos, y_pos);
        else ctx.lineTo(x_pos, y_pos);
    }
    ctx.stroke();
}

function drawCrispLine(ctx, universe, value, color) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    const x_pos = (value - universe.min) / (universe.max - universe.min) * w;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]); 
    ctx.beginPath();
    ctx.moveTo(x_pos, 0);
    ctx.lineTo(x_pos, h);
    ctx.stroke();
    ctx.setLineDash([]);
}

function drawMamdaniOutput(ctx, universe, aggFunc, crispResult) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);
    
    drawMF(ctx, universe, tiempoMF.muy_corto, 'rgba(150, 150, 150, 0.3)');
    drawMF(ctx, universe, tiempoMF.corto, 'rgba(150, 150, 150, 0.3)');
    drawMF(ctx, universe, tiempoMF.medio, 'rgba(150, 150, 150, 0.3)');
    drawMF(ctx, universe, tiempoMF.largo, 'rgba(150, 150, 150, 0.3)');

    ctx.fillStyle = 'rgba(231, 76, 60, 0.4)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x_val = universe.min; x_val <= universe.max; x_val += 0.1) {
        const mu = aggFunc(x_val);
        const x_pos = (x_val - universe.min) / (universe.max - universe.min) * w;
        const y_pos = (1 - mu) * (h - 10);
        ctx.lineTo(x_pos, y_pos);
    }
    const last_x_pos = (universe.max - universe.min) / (universe.max - universe.min) * w;
    ctx.lineTo(last_x_pos, h);
    ctx.closePath();
    ctx.fill();
    
    drawCrispLine(ctx, universe, crispResult, '#d9534f');
}

function drawSugenoOutput(ctx, universe, ruleStrengths, crispResult) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);
    
    const barWidth = 10;
    
    ctx.font = '10px Arial';
    ctx.textAlign = 'center';
    
    for (const rule of ruleStrengths) {
        if (rule.strength > 0.01) { // Solo dibujar si tiene algo de fuerza
            const x_pos = (rule.sugeno_val - universe.min) / (universe.max - universe.min) * w;
            const barHeight = rule.strength * (h - 20); // (h-20) para margen
            const y_pos = (h - 10) - barHeight;
            
            ctx.fillStyle = 'rgba(52, 152, 219, 0.6)';
            ctx.fillRect(x_pos - barWidth / 2, y_pos, barWidth, barHeight);
            
            ctx.fillStyle = '#000';
            ctx.fillText(`${rule.sugeno_val} min`, x_pos, y_pos - 5);
            ctx.fillText(`(f: ${rule.strength.toFixed(2)})`, x_pos, h - 5);
        }
    }
    
    drawCrispLine(ctx, universe, crispResult, '#3498db');
}

function updateRuleMonitor(ruleStrengths, fuzzifiedGrades) {
    let html = '<h3>Grados de Pertenencia</h3>';
    html += `<p>Suciedad: B:<span>${fuzzifiedGrades.suciedad_baja.toFixed(2)}</span> M:<span>${fuzzifiedGrades.suciedad_media.toFixed(2)}</span> A:<span>${fuzzifiedGrades.suciedad_alta.toFixed(2)}</span></p>`;
    html += `<p>Grasa: B:<span>${fuzzifiedGrades.grasa_baja.toFixed(2)}</span> A:<span>${fuzzifiedGrades.grasa_alta.toFixed(2)}</span></p>`;
    html += `<p>Carga: P:<span>${fuzzifiedGrades.carga_pequeña.toFixed(2)}</span> M:<span>${fuzzifiedGrades.carga_mediana.toFixed(2)}</span> G:<span>${fuzzifiedGrades.carga_grande.toFixed(2)}</span></p>`;
    html += '<h3>Fuerza de Reglas</h3>';
    
    for (const rule of ruleStrengths) {
        html += `<p>${rule.name}: <span>${rule.strength.toFixed(3)}</span></p>`;
    }
    
    ruleVizDiv.innerHTML = html;
}

function updateSimulation() {
    const crispSuciedad = parseFloat(sliderSuciedad.value);
    const crispGrasa = parseFloat(sliderGrasa.value);
    const crispCarga = parseFloat(sliderCarga.value);
    const crispTejido = selectTejido.value;
    const fisType = document.querySelector('input[name="fis"]:checked').value;
    
    // 2. Actualizar etiquetas
    labelGrasa.textContent = crispGrasa.toFixed(1);
    labelCarga.textContent = crispCarga.toFixed(1);
    
    const fuzzifiedGrades = fuzzify({ 
        suciedad: crispSuciedad, 
        grasa: crispGrasa, 
        carga: crispCarga 
    });
    const ruleStrengths = applyRules(fuzzifiedGrades, crispTejido);
    
    let crispTiempo = 0;
    
    if (fisType === 'mamdani') {
        const { crispResult, aggregatedShapeFunc } = defuzzify_mamdani(ruleStrengths);
        crispTiempo = crispResult;

        drawMamdaniOutput(ctxSalida, U_TIEMPO, aggregatedShapeFunc, crispResult);
        resultadoTiempo.style.color = '#d9534f'; 
        
    } else { 
        const { crispResult } = defuzzify_sugeno(ruleStrengths);
        crispTiempo = crispResult;

        drawSugenoOutput(ctxSalida, U_TIEMPO, ruleStrengths, crispResult);
        resultadoTiempo.style.color = '#3498db';
    }

    resultadoTiempo.textContent = `Tiempo de Lavado: ${crispTiempo.toFixed(1)} min`;

    
    ctxMFs.clearRect(0, 0, canvasMFs.width, canvasMFs.height);

    drawMF(ctxMFs, U_ENTRADA, suciedadMF.baja, 'rgba(52, 152, 219, 0.5)');
    drawMF(ctxMFs, U_ENTRADA, suciedadMF.media, 'rgba(241, 196, 15, 0.5)');
    drawMF(ctxMFs, U_ENTRADA, suciedadMF.alta, 'rgba(231, 76, 60, 0.5)');

    drawMF(ctxMFs, U_ENTRADA, grasaMF.baja, 'rgba(46, 204, 113, 0.5)');
    drawMF(ctxMFs, U_ENTRADA, grasaMF.alta, 'rgba(155, 89, 182, 0.5)');
    
    drawCrispLine(ctxMFs, U_ENTRADA, crispSuciedad, '#e74c3c');
    drawCrispLine(ctxMFs, U_ENTRADA, crispGrasa, '#9b59b6');
    
    updateRuleMonitor(ruleStrengths, fuzzifiedGrades);
}

sliderSuciedad.addEventListener('input', updateSimulation);
sliderGrasa.addEventListener('input', updateSimulation);
sliderCarga.addEventListener('input', updateSimulation);
selectTejido.addEventListener('change', updateSimulation);
radioButtonsFIS.forEach(radio => radio.addEventListener('change', updateSimulation));

document.addEventListener('DOMContentLoaded', updateSimulation);