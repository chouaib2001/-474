// ملف التحليل المتطور للشارتات (نسخة مساعد التداول) - الإصدار 4.0
'use strict';

// --- الدالة الرئيسية لتنفيذ التحليل ---
async function performAdvancedAnalysis(file) {
    const startTime = Date.now();
    const progressFill = document.getElementById('progressFill');

    try {
        document.getElementById('analysisArea').style.display = 'block';
        document.getElementById('resultsArea').style.display = 'none';
        if (progressFill) progressFill.style.width = '10%';

        const [imageData, img] = await loadImageData(file);
        if (progressFill) progressFill.style.width = '20%';

        const candleAnalysis = await analyzeCandlesticks(imageData);
        const detailedCandles = candleAnalysis.candles; // Get detailed candles from the analysis

        const [sr, liquidity, volatility, ma, stochastic] = await Promise.all([
            analyzeSupportResistance(imageData),
            analyzeLiquidityZones(imageData),
            analyzeVolatility(imageData),
            analyzeMovingAverages(imageData, detailedCandles), // Pass detailedCandles to MA analysis
            analyzeStochastic(detailedCandles) // Pass detailedCandles to Stochastic
        ]);
        if (progressFill) progressFill.style.width = '80%';

        const recommendation = generateProfessionalRecommendation(candleAnalysis, sr, liquidity, volatility, ma, stochastic);
        if (progressFill) progressFill.style.width = '100%';

        const analysisTime = ((Date.now() - startTime) / 1000).toFixed(2);

        setTimeout(() => {
            displayAdvancedResults(recommendation, candleAnalysis, sr, volatility, ma, stochastic, analysisTime, img);
        }, 500);

    } catch (error) {
        console.error('خطأ في التحليل:', error);
        showError('حدث خطأ أثناء التحليل. يرجى المحاولة مرة أخرى.');
        resetAnalyzer();
    } finally {
        analysisInProgress = false;
    }
}

// --- دوال التحليل الاحترافية ---

function loadImageData(file) {
    return new Promise((resolve, reject) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', {
            willReadFrequently: true
        });
        const img = new Image();
        img.onload = () => {
            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);
            resolve([ctx.getImageData(0, 0, canvas.width, canvas.height), img]);
        };
        img.onerror = () => reject(new Error('فشل في تحميل الصورة'));
        img.src = URL.createObjectURL(file);
    });
}

// --- (مطور v4) دالة تحليل الشموع الشاملة ---
async function analyzeCandlesticks(imageData) {
    const {
        data: pixels,
        width,
        height
    } = imageData;
    const chartAreaHeight = height * 0.8;
    const candleWidthThreshold = 5; // Minimum width for a candle

    const isGreen = (r, g, b) => g > r + 20 && g > 100 && b < 150;
    const isRed = (r, g, b) => r > g + 20 && r > 100 && b < 150;
    const isBodyColor = (r, g, b) => isGreen(r, g, b) || isRed(r, g, b);

    // 1. Identify Candles
    let candles = [];
    let currentCandle = null;
    for (let x = width - 1; x >= 0; x--) {
        let columnColors = [];
        for (let y = 0; y < chartAreaHeight; y++) {
            const i = (y * width + x) * 4;
            if (isBodyColor(pixels[i], pixels[i + 1], pixels[i + 2])) {
                columnColors.push({ y, r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] });
            }
        }

        if (columnColors.length > 0) {
            if (!currentCandle) {
                currentCandle = { x_end: x, x_start: x, pixels: [] };
            }
            currentCandle.x_start = x;
            currentCandle.pixels.push(...columnColors);
        } else {
            if (currentCandle && (currentCandle.x_end - currentCandle.x_start + 1) >= candleWidthThreshold) {
                candles.push(currentCandle);
            }
            currentCandle = null;
        }
        if (candles.length >= 4) break; // We need at least 4 candles for some patterns
    }
    if (currentCandle && (currentCandle.x_end - currentCandle.x_start + 1) >= candleWidthThreshold && candles.length < 4) {
        candles.push(currentCandle);
    }

    // Sort candles by x_start (oldest first) for pattern analysis
    candles.sort((a, b) => a.x_start - b.x_start);

    // 2. Analyze each candle's details
    const detailedCandles = candles.map(candle => {
        let minBodyY = height, maxBodyY = 0;
        let minWickY = height, maxWickY = 0;
        let greenPixels = 0, redPixels = 0;

        candle.pixels.forEach(p => {
            minWickY = Math.min(minWickY, p.y);
            maxWickY = Math.max(maxWickY, p.y);
            if (isGreen(p.r, p.g, p.b)) greenPixels++;
            else if (isRed(p.r, p.g, p.b)) redPixels++;
        });

        const isCurrentGreen = greenPixels > redPixels;
        const isCurrentRed = redPixels > greenPixels;

        // Determine body top/bottom more accurately
        let bodyYs = candle.pixels.filter(p => (isCurrentGreen && isGreen(p.r,p.g,p.b)) || (isCurrentRed && isRed(p.r,p.g,p.b))).map(p => p.y);
        if (bodyYs.length > 0) {
            minBodyY = Math.min(...bodyYs);
            maxBodyY = Math.max(...bodyYs);
        }

        const open = isCurrentGreen ? maxBodyY : minBodyY;
        const close = isCurrentGreen ? minBodyY : maxBodyY;

        return {
            x_start: candle.x_start,
            x_end: candle.x_end,
            high: minWickY, // Inverted Y-axis: lower Y-value means higher price
            low: maxWickY, // Inverted Y-axis: higher Y-value means lower price
            open: open,
            close: close,
            isGreen: isCurrentGreen,
            isRed: isCurrentRed,
            bodyTop: minBodyY,
            bodyBottom: maxBodyY,
            bodySize: Math.abs(open - close),
            totalHeight: Math.abs(minWickY - maxWickY),
            upperWick: isCurrentGreen ? (maxBodyY - minWickY) : (minBodyY - minWickY),
            lowerWick: isCurrentGreen ? (maxWickY - minBodyY) : (maxWickY - maxBodyY),
        };
    });

    // 3. Detect Patterns
    let detectedPatterns = [];
    if (detailedCandles.length > 0) {
        const c1 = detailedCandles[detailedCandles.length - 1]; // Current candle

        // Doji
        if (c1.bodySize < c1.totalHeight * 0.1 && c1.totalHeight > 0) {
            detectedPatterns.push({
                name: "Doji",
                text: "شمعة دوجي (Doji)",
                signal: "HOLD",
                y_level: c1.close
            });
        }

        // Hammer / Hanging Man
        if (c1.totalHeight > 0 && c1.bodySize < c1.totalHeight * 0.3) { // Small body
            if (c1.lowerWick > c1.bodySize * 2 && c1.upperWick < c1.bodySize * 0.5) { // Long lower wick, small upper wick
                detectedPatterns.push({
                    name: "Hammer",
                    text: "شمعة مطرقة (Hammer)",
                    signal: "CALL",
                    y_level: c1.low
                });
            } else if (c1.upperWick > c1.bodySize * 2 && c1.lowerWick < c1.bodySize * 0.5) { // Long upper wick, small lower wick
                detectedPatterns.push({
                    name: "Hanging Man",
                    text: "شمعة رجل مشنوق (Hanging Man)",
                    signal: "PUT",
                    y_level: c1.high
                });
            }
        }

        // Engulfing Pattern
        if (detailedCandles.length >= 2) {
            const c0 = detailedCandles[detailedCandles.length - 2]; // Previous candle
            if (c1.isGreen && c0.isRed && c1.close < c0.open && c1.open > c0.close && c1.bodySize > c0.bodySize) {
                detectedPatterns.push({
                    name: "Bullish Engulfing",
                    text: "نمط ابتلاع شرائي (Bullish Engulfing)",
                    signal: "CALL",
                    y_level: c1.low
                });
            } else if (c1.isRed && c0.isGreen && c1.close > c0.open && c1.open < c0.close && c1.bodySize > c0.bodySize) {
                detectedPatterns.push({
                    name: "Bearish Engulfing",
                    text: "نمط ابتلاع بيعي (Bearish Engulfing)",
                    signal: "PUT",
                    y_level: c1.high
                });
            }
        }

        // Harami Pattern
        if (detailedCandles.length >= 2) {
            const c0 = detailedCandles[detailedCandles.length - 2]; // Previous candle
            if (c0.bodySize > c1.bodySize * 2) { // Previous candle is large
                if (c0.isRed && c1.isGreen && c1.open > c0.close && c1.close < c0.open) { // Green inside red
                    detectedPatterns.push({
                        name: "Bullish Harami",
                        text: "نمط هارامي شرائي (Bullish Harami)",
                        signal: "CALL",
                        y_level: c1.low
                    });
                } else if (c0.isGreen && c1.isRed && c1.open < c0.close && c1.close > c0.open) { // Red inside green
                    detectedPatterns.push({
                        name: "Bearish Harami",
                        text: "نمط هارامي بيعي (Bearish Harami)",
                        signal: "PUT",
                        y_level: c1.high
                    });
                }
            }
        }

        // Morning Star / Evening Star
        if (detailedCandles.length >= 3) {
            const c0 = detailedCandles[detailedCandles.length - 3]; // Third last candle
            const c1 = detailedCandles[detailedCandles.length - 2]; // Second last candle (star)
            const c2 = detailedCandles[detailedCandles.length - 1]; // Current candle

            // Morning Star: Bearish, small body (gap down), Bullish
            if (c0.isRed && c1.bodySize < c1.totalHeight * 0.5 && c2.isGreen &&
                c1.close < c0.close && c1.open < c0.close && // Gap down from c0
                c2.open > c1.close && c2.close > c0.close) { // Gap up from c1, closes into c0 body
                detectedPatterns.push({
                    name: "Morning Star",
                    text: "نمط نجمة الصباح (Morning Star)",
                    signal: "CALL",
                    y_level: c2.low
                });
            }
            // Evening Star: Bullish, small body (gap up), Bearish
            else if (c0.isGreen && c1.bodySize < c1.totalHeight * 0.5 && c2.isRed &&
                c1.close > c0.close && c1.open > c0.close && // Gap up from c0
                c2.open < c1.close && c2.close < c0.close) { // Gap down from c1, closes into c0 body
                detectedPatterns.push({
                    name: "Evening Star",
                    text: "نمط نجمة المساء (Evening Star)",
                    signal: "PUT",
                    y_level: c2.high
                });
            }
        }

        // Three White Soldiers / Three Black Crows
        if (detailedCandles.length >= 3) {
            const c0 = detailedCandles[detailedCandles.length - 3];
            const c1 = detailedCandles[detailedCandles.length - 2];
            const c2 = detailedCandles[detailedCandles.length - 1];

            // Three White Soldiers: three consecutive long green candles closing higher
            if (c0.isGreen && c1.isGreen && c2.isGreen &&
                c0.bodySize > c0.totalHeight * 0.6 &&
                c1.bodySize > c1.totalHeight * 0.6 &&
                c2.bodySize > c2.totalHeight * 0.6 &&
                c1.close > c0.close && c1.open > c0.open && // c1 opens within c0 body and closes higher
                c2.close > c1.close && c2.open > c1.open) { // c2 opens within c1 body and closes higher
                detectedPatterns.push({
                    name: "Three White Soldiers",
                    text: "نمط الجنود البيض الثلاثة (Three White Soldiers)",
                    signal: "CALL",
                    y_level: c2.low
                });
            }
            // Three Black Crows: three consecutive long red candles closing lower
            else if (c0.isRed && c1.isRed && c2.isRed &&
                c0.bodySize > c0.totalHeight * 0.6 &&
                c1.bodySize > c1.totalHeight * 0.6 &&
                c2.bodySize > c2.totalHeight * 0.6 &&
                c1.close < c0.close && c1.open < c0.open && // c1 opens within c0 body and closes lower
                c2.close < c1.close && c2.open < c1.open) { // c2 opens within c1 body and closes lower
                detectedPatterns.push({
                    name: "Three Black Crows",
                    text: "نمط الغربان السوداء الثلاثة (Three Black Crows)",
                    signal: "PUT",
                    y_level: c2.high
                });
            }
        }

        // Dark Cloud Cover / Piercing Pattern
        if (detailedCandles.length >= 2) {
            const c0 = detailedCandles[detailedCandles.length - 2];
            const c1 = detailedCandles[detailedCandles.length - 1];

            // Dark Cloud Cover: Bullish candle followed by Bearish candle that opens above high and closes below midpoint of previous body
            if (c0.isGreen && c1.isRed &&
                c1.open < c0.high && c1.open > c0.close && // c1 opens above c0 close
                c1.close > c0.open && c1.close < (c0.open + c0.close) / 2) { // c1 closes below midpoint of c0
                detectedPatterns.push({
                    name: "Dark Cloud Cover",
                    text: "نمط غطاء السحابة الداكنة (Dark Cloud Cover)",
                    signal: "PUT",
                    y_level: c1.high
                });
            }
            // Piercing Pattern: Bearish candle followed by Bullish candle that opens below low and closes above midpoint of previous body
            else if (c0.isRed && c1.isGreen &&
                c1.open > c0.low && c1.open < c0.close && // c1 opens below c0 close
                c1.close < c0.open && c1.close > (c0.open + c0.close) / 2) { // c1 closes above midpoint of c0
                detectedPatterns.push({
                    name: "Piercing Pattern",
                    text: "نمط الاختراق (Piercing Pattern)",
                    signal: "CALL",
                    y_level: c1.low
                });
            }
        }

        // Tweezer Top / Tweezer Bottom
        if (detailedCandles.length >= 2) {
            const c0 = detailedCandles[detailedCandles.length - 2];
            const c1 = detailedCandles[detailedCandles.length - 1];
            const tolerance = 5; // pixel tolerance for matching highs/lows

            // Tweezer Top: Matching highs, often with opposite colored bodies
            if (Math.abs(c0.high - c1.high) <= tolerance && c0.isGreen && c1.isRed) {
                detectedPatterns.push({
                    name: "Tweezer Top",
                    text: "نمط قمة الملقط (Tweezer Top)",
                    signal: "PUT",
                    y_level: c1.high
                });
            }
            // Tweezer Bottom: Matching lows, often with opposite colored bodies
            else if (Math.abs(c0.low - c1.low) <= tolerance && c0.isRed && c1.isGreen) {
                detectedPatterns.push({
                    name: "Tweezer Bottom",
                    text: "نمط قاع الملقط (Tweezer Bottom)",
                    signal: "CALL",
                    y_level: c1.low
                });
            }
        }

        // Inside Bar (Harami is a type of Inside Bar, but this is more general)
        if (detailedCandles.length >= 2) {
            const c0 = detailedCandles[detailedCandles.length - 2];
            const c1 = detailedCandles[detailedCandles.length - 1];

            if (c1.high >= c0.high && c1.low <= c0.low) { // c1 is completely contained within c0
                detectedPatterns.push({
                    name: "Inside Bar",
                    text: "شمعة داخلية (Inside Bar)",
                    signal: "HOLD", // Often indicates consolidation/indecision
                    y_level: c1.close
                });
            }
        }

        // Outside Bar (Engulfing is a type of Outside Bar, but this is more general)
        if (detailedCandles.length >= 2) {
            const c0 = detailedCandles[detailedCandles.length - 2];
            const c1 = detailedCandles[detailedCandles.length - 1];

            if (c1.high > c0.high && c1.low < c0.low) { // c1 completely engulfs c0
                detectedPatterns.push({
                    name: "Outside Bar",
                    text: "شمعة خارجية (Outside Bar)",
                    signal: "HOLD", // Can indicate reversal or continuation, needs more context
                    y_level: c1.close
                });
            }
        }

    }

    const mainPattern = detectedPatterns.length > 0 ? detectedPatterns[detectedPatterns.length - 1] : {
        text: "لم يتم تحديد نمط",
        signal: "HOLD"
    };
    return {
        pattern: mainPattern.text,
        signal: mainPattern.signal,
        patterns: detectedPatterns,
        candles: detailedCandles
    };
}

// --- (مطور v4) إصدار التوصية والملخص ---
// Added williamsR to the function arguments
function generateProfessionalRecommendation(candle, sr, liquidity, volatility, ma, stochastic) {
    let buyScore = 0,
        sellScore = 0,
        summary = [];
    const tolerance = 25; // مسافة السماح بين الشمعة والمستوى بالبكسل (تم زيادتها)
    let confirmedSignalUsed = false;

    // 1. نظام تأكيد الإشارات (الأولوية القصوى)
    if (candle.patterns.length > 0 && sr.levels.length > 0) {
        candle.patterns.forEach(p => {
            if (p.signal === 'HOLD') return; // نتجاهل الدوجي في التأكيد المباشر
            sr.levels.forEach(lvl => {
                if (Math.abs(p.y_level - lvl.y) < tolerance) {
                    const reason = `**سبب رئيسي:** ظهور **${p.text}** عند مستوى دعم/مقاومة حاسم.`;
                    summary.push({
                        icon: '⭐',
                        text: reason,
                        type: p.signal === 'CALL' ? 'buy' : 'sell'
                    });
                    if (p.signal === 'CALL') buyScore += 5;
                    else sellScore += 5;
                    confirmedSignalUsed = true;
                }
            });
        });
    }

    // 2. الأنماط غير المؤكدة (الأولوية الثانية)
    if (!confirmedSignalUsed && candle.patterns.length > 0) {
        candle.patterns.forEach(p => {
            const reason = `سبب محتمل: ظهور نمط **${p.text}**.`;
            const type = p.signal === 'HOLD' ? 'neutral' : (p.signal === 'CALL' ? 'buy' : 'sell');
            summary.push({
                icon: '🕯️',
                text: reason,
                type
            });
            if (p.signal === 'CALL') buyScore += 3.5; // تم زيادة النقاط
            else if (p.signal === 'PUT') sellScore += 3.5; // تم زيادة النقاط
        });
    }

    // 3. العوامل المساعدة
    if (ma.position === 'فوق المتوسط') {
        buyScore += 2;
        summary.push({
            icon: '📈',
            text: 'السعر يتداول فوق المتوسط المتحرك.',
            type: 'buy'
        });
    } // تم زيادة النقاط
    else if (ma.position === 'تحت المتوسط') {
        sellScore += 2;
        summary.push({
            icon: '📉',
            text: 'السعر يتداول تحت المتوسط المتحرك.',
            type: 'sell'
        });
    } // تم زيادة النقاط

    // Stochastic Oscillator
    if (stochastic.signal === 'CALL') {
        buyScore += 2.5;
        summary.push({
            icon: '📊',
            text: `مؤشر Stochastic (${stochastic.valueK}, ${stochastic.valueD}) في منطقة تشبع بيعي أو تقاطع إيجابي.`, 
            type: 'buy'
        });
    } else if (stochastic.signal === 'PUT') {
        sellScore += 2.5;
        summary.push({
            icon: '📊',
            text: `مؤشر Stochastic (${stochastic.valueK}, ${stochastic.valueD}) في منطقة تشبع شرائي أو تقاطع سلبي.`, 
            type: 'sell'
        });
    }

    if (volatility.level === 'مرتفع') summary.push({
        icon: '🔥',
        text: 'تقلبات السوق مرتفعة.',
        type: 'neutral'
    });

    // --- القرار النهائي ---
    let recommendation, confidence, strength, color;
    const scoreDifference = Math.abs(buyScore - sellScore);

    if (confirmedSignalUsed) {
        strength = "إشارة قوية ومؤكدة";
        confidence = Math.min(98, 80 + scoreDifference * 2);
    } else {
        strength = "إشارة محتملة";
        confidence = Math.min(98, 55 + scoreDifference * 8);
    }

    if (buyScore === 0 && sellScore === 0 || scoreDifference < 0.5 && !confirmedSignalUsed) { // تم تقليل العتبة
        recommendation = "⏸️ HOLD";
        strength = "إشارة غير واضحة، يفضل الانتظار";
        color = "var(--text-muted)";
        confidence = 40 + scoreDifference * 10;
    } else if (buyScore > sellScore) {
        recommendation = "🔵 CALL";
        color = "var(--success-green)";
    } else {
        recommendation = "🔴 PUT";
        color = "var(--danger-red)";
    }

    return {
        recommendation,
        confidence: Math.round(confidence),
        strength,
        color,
        summary
    };
}

// ############# الكود القديم (مع تعديلات طفيفة) #############
async function analyzeSupportResistance(imageData) {
    const {
        data: pixels,
        width,
        height
    } = imageData;
    const y_hits = new Array(height).fill(0);
    for (let y = Math.floor(height * 0.05); y < Math.floor(height * 0.95); y++) { // Expanded search area
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            if (pixels[i] > 100 || pixels[i + 1] > 100) y_hits[y]++;
        }
    }
    const peaks = [];
    for (let y = 1; y < y_hits.length - 1; y++) {
        if (y_hits[y] > y_hits[y - 1] && y_hits[y] > y_hits[y + 1] && y_hits[y] > width * 0.05) {
            peaks.push({
                y,
                hits: y_hits[y]
            });
        }
    }
    peaks.sort((a, b) => b.hits - a.hits);
    const finalLevels = [];
    const minDistance = 40; // Increased minimum pixel distance between S/R levels

    for (const level of peaks) {
        let isTooClose = false;
        for (const finalLevel of finalLevels) {
            if (Math.abs(level.y - finalLevel.y) < minDistance) {
                isTooClose = true;
                break;
            }
        }
        if (!isTooClose) {
            finalLevels.push(level);
        }
        if (finalLevels.length >= 5) break; // Limit to top 5 significant levels
    }

    return {
        levels: finalLevels,
        text: `تم تحديد ${finalLevels.length} مستويات دعم/مقاومة رئيسية.`
    };
}


// Improved analyzeLiquidityZones
async function analyzeLiquidityZones(imageData) {
    const {
        data: pixels,
        width,
        height
    } = imageData;
    const chartAreaHeight = height * 0.8;
    const horizontalLineThreshold = width * 0.1; // A line must span at least 10% of width

    let liquidityZonesCount = 0;
    const detectedYLevels = new Set();

    // Iterate through horizontal lines to find potential liquidity zones
    for (let y = Math.floor(height * 0.1); y < chartAreaHeight; y += 5) { // Check every 5 pixels vertically
        let consecutivePixels = 0;
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            // Check for non-white pixels (assuming lines are colored)
            if (pixels[i] < 250 || pixels[i + 1] < 250 || pixels[i + 2] < 250) {
                consecutivePixels++;
            } else {
                if (consecutivePixels >= horizontalLineThreshold) {
                    // Found a significant horizontal line
                    // Check if this level is already close to a detected S/R level
                    let isNearSR = false;
                    // This would ideally check against sr.levels, but sr is not available here.
                    // For now, just count distinct strong horizontal lines.
                    if (!detectedYLevels.has(y)) { // Simple check for distinctness
                        liquidityZonesCount++;
                        detectedYLevels.add(y);
                    }
                }
                consecutivePixels = 0;
            }
        }
        if (consecutivePixels >= horizontalLineThreshold) { // Check at end of row
            if (!detectedYLevels.has(y)) {
                liquidityZonesCount++;
                detectedYLevels.add(y);
            }
        }
    }

    // A very basic heuristic: if many horizontal lines, maybe more liquidity zones
    let text = 'لم يتم تحديد مناطق سيولة واضحة';
    if (liquidityZonesCount > 0) {
        text = `تم تحديد حوالي ${liquidityZonesCount} منطقة سيولة محتملة.`;
    }

    return {
        zones: liquidityZonesCount,
        text: text
    };
}

async function analyzeVolatility(imageData) {
    const {
        data: pixels,
        width,
        height
    } = imageData;
    let candleHeights = [];
    for (let x = 0; x < width; x += Math.floor(width / 50)) {
        let startY = -1,
            endY = -1;
        for (let y = 0; y < height; y++) {
            const i = (y * width + x) * 4;
            if (pixels[i] > 100 || pixels[i + 1] > 100) {
                if (startY === -1) startY = y;
                endY = y;
            }
        }
        if (startY !== -1) candleHeights.push(endY - startY);
    }
    if (candleHeights.length === 0) return {
        level: 'غير معروف'
    };
    const avgHeight = candleHeights.reduce((a, b) => a + b, 0) / candleHeights.length;
    let level = 'متوسط';
    if (avgHeight > height * 0.1) level = 'مرتفع';
    else if (avgHeight < height * 0.03) level = 'منخفض';
    return {
        level
    };
}
async function analyzeMovingAverages(imageData, detailedCandles) {
    const {
        data: pixels,
        width,
        height
    } = imageData;

    const chartAreaHeight = height * 0.95; // Search almost entire chart height
    const lineMinLength = width * 0.1; // Minimum length for a line segment
    const colorTolerance = 20; // Tolerance for color matching

    let maLines = [];

    // Iterate through each horizontal line (pixel row)
    for (let y = Math.floor(height * 0.05); y < chartAreaHeight; y++) {
        let currentLineSegment = [];
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];

            // Check if pixel is not white (background)
            if (r < 250 || g < 250 || b < 250) {
                currentLineSegment.push({ x, r, g, b });
            } else {
                // End of a segment, process it
                if (currentLineSegment.length >= lineMinLength) {
                    const firstPixel = currentLineSegment[0];
                    const isConsistentColor = currentLineSegment.every(p => 
                        Math.abs(p.r - firstPixel.r) < colorTolerance &&
                        Math.abs(p.g - firstPixel.g) < colorTolerance &&
                        Math.abs(p.b - firstPixel.b) < colorTolerance
                    );

                    if (isConsistentColor) {
                        // Found a potential MA line segment
                        // Group nearby segments into a single MA line
                        let foundExistingMALine = false;
                        for (let ma of maLines) {
                            if (Math.abs(ma.y - y) < 5 && 
                                Math.abs(ma.r - firstPixel.r) < colorTolerance &&
                                Math.abs(ma.g - firstPixel.g) < colorTolerance &&
                                Math.abs(ma.b - firstPixel.b) < colorTolerance) {
                                ma.strength += currentLineSegment.length; // Add strength
                                foundExistingMALine = true;
                                break;
                            }
                        }
                        if (!foundExistingMALine) {
                            maLines.push({ y, r: firstPixel.r, g: firstPixel.g, b: firstPixel.b, strength: currentLineSegment.length });
                        }
                    }
                }
                currentLineSegment = [];
            }
        }
        // Process segment at the end of the row
        if (currentLineSegment.length >= lineMinLength) {
            const firstPixel = currentLineSegment[0];
            const isConsistentColor = currentLineSegment.every(p => 
                Math.abs(p.r - firstPixel.r) < colorTolerance &&
                Math.abs(p.g - firstPixel.g) < colorTolerance &&
                Math.abs(p.b - firstPixel.b) < colorTolerance
            );

            if (isConsistentColor) {
                let foundExistingMALine = false;
                for (let ma of maLines) {
                    if (Math.abs(ma.y - y) < 5 && 
                        Math.abs(ma.r - firstPixel.r) < colorTolerance &&
                        Math.abs(ma.g - firstPixel.g) < colorTolerance &&
                        Math.abs(ma.b - firstPixel.b) < colorTolerance) {
                        ma.strength += currentLineSegment.length;
                        foundExistingMALine = true;
                        break;
                    }
                }
                if (!foundExistingMALine) {
                    maLines.push({ y, r: firstPixel.r, g: firstPixel.g, b: firstPixel.b, strength: currentLineSegment.length });
                }
            }
        }
    }

    // Sort MA lines by strength and filter out weak ones
    maLines.sort((a, b) => b.strength - a.strength);
    const significantMALines = maLines.filter(ma => ma.strength > width * 0.2); // Only consider lines covering at least 20% of width

    let position = 'غير محدد';
    if (significantMALines.length > 0 && detailedCandles.length > 0) {
        const latestCandleCloseY = detailedCandles[detailedCandles.length - 1].close; // Y-coordinate of latest candle close
        const mainMALine = significantMALines[0]; // Consider the strongest MA line

        if (latestCandleCloseY < mainMALine.y) { // Remember: lower Y means higher price
            position = 'فوق المتوسط';
        } else if (latestCandleCloseY > mainMALine.y) {
            position = 'تحت المتوسط';
        }
    }

    return {
        position,
        lines: significantMALines.map(ma => ({ y: ma.y, color: `rgb(${ma.r},${ma.g},${ma.b})` }))
    };
}

async function analyzeStochastic(detailedCandles) {
    const periodK = 14; // Common period for %K
    const periodD = 3;  // Common period for %D (SMA of %K)

    if (detailedCandles.length < periodK + periodD) {
        return { valueK: 50, valueD: 50, level: 'محايد', signal: 'HOLD' }; // Not enough data
    }

    // Calculate %K
    const highestHighs = [];
    const lowestLows = [];
    const closes = [];

    for (let i = 0; i < detailedCandles.length; i++) {
        closes.push(detailedCandles[i].close);
        let highSlice = detailedCandles.slice(Math.max(0, i - periodK + 1), i + 1).map(c => c.high);
        let lowSlice = detailedCandles.slice(Math.max(0, i - periodK + 1), i + 1).map(c => c.low);
        highestHighs.push(Math.min(...highSlice)); // Inverted Y-axis: min Y is highest price
        lowestLows.push(Math.max(...lowSlice));   // Inverted Y-axis: max Y is lowest price
    }

    const percentK = closes.map((close, index) => {
        const HH = highestHighs[index];
        const LL = lowestLows[index];
        if (HH === LL) return 50; // Avoid division by zero
        return ((close - LL) / (HH - LL)) * 100; // Inverted Y-axis for calculation
    });

    // Calculate %D (SMA of %K)
    const percentD = percentK.map((k, index, arr) => {
        if (index < periodD - 1) return 50; // Not enough data for SMA
        const sum = arr.slice(index - periodD + 1, index + 1).reduce((a, b) => a + b, 0);
        return sum / periodD;
    });

    const latestK = percentK[percentK.length - 1];
    const latestD = percentD[percentD.length - 1];

    let level = 'محايد';
    let signal = 'HOLD';

    // Overbought/Oversold
    if (latestK > 80 && latestD > 80) {
        level = 'تشبع شرائي';
        signal = 'PUT';
    } else if (latestK < 20 && latestD < 20) {
        level = 'تشبع بيعي';
        signal = 'CALL';
    }

    // Crossovers (simplified for single image)
    if (percentK.length >= 2 && percentD.length >= 2) {
        const prevK = percentK[percentK.length - 2];
        const prevD = percentD[percentD.length - 2];

        // Bullish crossover
        if (latestK > latestD && prevK <= prevD && latestK < 80) {
            signal = 'CALL';
        }
        // Bearish crossover
        else if (latestK < latestD && prevK >= prevD && latestK > 20) {
            signal = 'PUT';
        }
    }

    return { valueK: Math.round(latestK), valueD: Math.round(latestD), level, signal };
}


// Modified displayAdvancedResults to include williamsR
function displayAdvancedResults(recommendation, candle, sr, volatility, ma, stochastic, analysisTime, img) {
    document.getElementById('analysisArea').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'block';
    const el = (id) => document.getElementById(id);

    // --- Drawing on Canvas ---
    const canvas = el('visualAnalysisCanvas');
    const ctx = canvas.getContext('2d');

    // Set canvas dimensions to match image
    canvas.width = img.width;
    canvas.height = img.height;

    // Draw the original image
    ctx.drawImage(img, 0, 0);

    // Draw S/R lines
    ctx.strokeStyle = 'rgba(255, 255, 0, 0.7)'; // Yellow, semi-transparent
    ctx.lineWidth = 2;
    ctx.beginPath();
    sr.levels.forEach(level => {
        ctx.moveTo(0, level.y);
        ctx.lineTo(canvas.width, level.y);
    });
    ctx.stroke();
    // --- End Drawing on Canvas ---

    el('recommendation').textContent = recommendation.recommendation;
    el('recommendation').style.color = recommendation.color;
    el('confidence').textContent = `نسبة الثقة: ${recommendation.confidence}%`;
    el('strength').textContent = recommendation.strength;
    el('candlePattern').textContent = candle.pattern;
    el('srAnalysis').textContent = sr.text;
    el('volatilityAnalysis').textContent = volatility.level;

    // Display Stochastic
    const stochasticEl = document.createElement('div');
    stochasticEl.className = 'detail-card';
    stochasticEl.innerHTML = `<div class="detail-title">مؤشر Stochastic</div><div class="detail-value">%K: ${stochastic.valueK}, %D: ${stochastic.valueD} (${stochastic.level})</div>`;
    el('analysisDetailsContainer').appendChild(stochasticEl);

    const summaryList = el('analysisSummary');
    summaryList.innerHTML = '';
    recommendation.summary.forEach(item => {
        const li = document.createElement('li');
        li.className = item.type;
        li.innerHTML = `<span class="summary-icon">${item.icon}</span> ${item.text}`;
        summaryList.appendChild(li);
    });
    console.log('تفاصيل التحليل الكاملة:', {
        recommendation,
        candle,
        sr,
        volatility,
        ma,
        stochastic,
        analysisTime
    });
    startResultsCountdown();
}

function startResultsCountdown() {
    let countdown = 5;
    const resultsArea = document.getElementById('resultsArea');
    if (!resultsArea) return;
    const countdownOverlay = document.createElement('div');
    countdownOverlay.className = 'countdown-overlay';
    countdownOverlay.innerHTML = `
        <div class="countdown-text">
            <div>ستختفي التوصية خلال</div>
            <div class="countdown-number" id="countdownNumber">${countdown}</div>
            <div>ثوانٍ</div>
        </div>
    `;
    setTimeout(() => {
        resultsArea.style.position = 'relative';
        resultsArea.appendChild(countdownOverlay);
        const countdownInterval = setInterval(() => {
            countdown--;
            const countdownNumberEl = document.getElementById('countdownNumber');
            if (countdownNumberEl) countdownNumberEl.textContent = countdown;
            if (countdown <= 0) {
                clearInterval(countdownInterval);
                resultsArea.classList.add('fade-out');
                setTimeout(() => {
                    resetAnalyzer();
                    clearImageData();
                }, 1000);
            }
        }, 1000);
    }, 1000);
}
if (typeof window !== 'undefined') {
    window.performAdvancedAnalysis = performAdvancedAnalysis;
}