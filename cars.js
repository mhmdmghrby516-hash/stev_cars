// ======================================================
// cars.js - خوارزمية KNN للتوصية بالسيارات (إصدار مبسط)
// ======================================================

const fs = require('fs');
const csv = require('csv-parser');

// خرائط الترميز (تحويل النصوص إلى أرقام)
const categoryMap = {};
const efficiencyMap = { Low: 0, Medium: 1, High: 2 };
const modelMap = {};

/**
 * دالة لترميز قيمة نصية إلى رقم فريد
 * @param {string} value - القيمة النصية
 * @param {object} map - الكائن الذي يحتوي على الخريطة
 * @returns {number} - الرقم المرمز
 */
function encode(value, map) {
    if (!(value in map)) {
        map[value] = Object.keys(map).length;
    }
    return map[value];
}

/**
 * حساب المسافة الإقليدية بين متجهين
 * @param {number[]} a - المتجه الأول
 * @param {number[]} b - المتجه الثاني
 * @returns {number} - المسافة
 */
function euclideanDistance(a, b) {
    return Math.sqrt(a.reduce((sum, val, i) => sum + (val - b[i]) ** 2, 0));
}

/**
 * خوارزمية KNN: إيجاد أقرب السيارات للمدخلات
 * @param {object} input - مدخلات المستخدم { category, efficiency, model }
 * @param {object[]} dataset - مجموعة البيانات
 * @param {number} k - عدد الجيران
 * @returns {string[]} - أسماء السيارات الموصى بها
 */
function knnRecommend(input, dataset, k = 5) {
    // تحويل المدخلات إلى متجه عددي
    const inputVector = [
        encode(input.category, categoryMap),
        encode(input.efficiency, efficiencyMap),
        encode(input.model, modelMap),
    ];

    // حساب المسافات لكل سيارة في المجموعة
    const distances = dataset.map((car) => {
        const carVector = [
            encode(car.category, categoryMap),
            encode(car.efficiency, efficiencyMap),
            encode(car.model, modelMap),
        ];
        return {
            name: car.name,
            distance: euclideanDistance(inputVector, carVector),
        };
    });

    // ترتيب المسافات تصاعدياً واختيار أقرب k
    distances.sort((a, b) => a.distance - b.distance);
    const nearest = distances.slice(0, k);
    return nearest.map((n) => n.name);
}

// ------------------- تحميل البيانات من CSV -------------------
const cars = [];
fs.createReadStream('cars.csv')
    .pipe(csv())
    .on('data', (row) => {
        cars.push({
            category: row.category,
            efficiency: row.efficiency,
            model: row.model,
            name: row.name,
        });
    })
    .on('end', () => {
        console.log('تم تحميل البيانات بنجاح!');

        // مثال: مدخلات المستخدم
        const userInput = {
            category: 'Sedan',
            efficiency: 'Low',
            model: 'Kia',
        };

        const recommendations = knnRecommend(userInput, cars, 3);
        console.log('السيارات الموصى بها:', recommendations);
    });