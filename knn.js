// ======================================================
// knn.js - خوارزمية KNN متقدمة مع حساب الدقة (Accuracy)
// ======================================================

const fs = require('fs');
const csv = require('csv-parser');

// ------------------- الخرائط -------------------
const categoryMap = {};
const efficiencyMap = {};
const modelMap = {};
const nameMap = {};

/**
 * ترميز قيمة إلى رقم فريد
 */
function encode(value, map) {
    if (!(value in map)) {
        map[value] = Object.keys(map).length;
    }
    return map[value];
}

/**
 * فك الترميز (الحصول على النص من الرقم)
 */
function decode(value, map) {
    return Object.keys(map).find(key => map[key] === value);
}

/**
 * المسافة الإقليدية
 */
function euclideanDistance(a, b) {
    return Math.sqrt(a.reduce((sum, val, i) => sum + (val - b[i]) ** 2, 0));
}

/**
 * خوارزمية KNN الأساسية
 * @param {number[]} input - المتجه المدخل
 * @param {object[]} dataset - مصفوفة السيارات { vector, name }
 * @param {number} k - عدد الجيران
 * @returns {object[]} - أقرب k سيارة مع المسافات
 */
function knn(input, dataset, k = 3) {
    const distances = dataset.map(car => {
        const dist = euclideanDistance(input, car.vector);
        return { name: car.name, vector: car.vector, distance: dist };
    });
    distances.sort((a, b) => a.distance - b.distance);
    return distances.slice(0, k);
}

// ------------------- تحميل البيانات -------------------
const cars = [];

fs.createReadStream('cars.csv')
    .pipe(csv())
    .on('data', row => {
        // ترميز كل الحقول
        const encoded = {
            price: Number(row.price),
            passengers: Number(row.passengers),
            efficiency: encode(row.efficiency, efficiencyMap),
            model: encode(row.model, modelMap),
            category: encode(row.category, categoryMap),
            name: encode(row.name, nameMap)
        };

        cars.push({
            vector: [
                encoded.price,
                encoded.passengers,
                encoded.efficiency,
                encoded.model,
                encoded.category
            ],
            name: encoded.name
        });
    })
    .on('end', () => {
        console.log("تم تحميل البيانات بنجاح!");

        // ------------------- حساب الدقة (Leave-One-Out) -------------------
        let correct = 0;
        for (let i = 0; i < cars.length; i++) {
            const testCar = cars[i];
            const trainData = cars.filter((_, idx) => idx !== i);

            const neighbors = knn(testCar.vector, trainData, 3);
            const predictedName = neighbors[0].name; // أقرب جار

            if (predictedName === testCar.name) correct++;
        }

        const accuracy = (correct / cars.length) * 100;
        console.log("======================================");
        console.log("دقة خوارزمية KNN:", accuracy.toFixed(2) + "%");
        console.log("======================================");

        // ------------------- مثال على إدخال المستخدم -------------------
        const userInput = {
            price: 35000,
            passengers: 2,
            efficiency: encode("High", efficiencyMap),
            category: encode("Sport", categoryMap)
        };

        const vector = [
            userInput.price,
            userInput.passengers,
            userInput.efficiency,
            userInput.model, // قد يكون غير محدد، سنستخدم 0
            userInput.category
        ];

        const result = knn(vector, cars, 1);
        const carNameDecoded = decode(result[0].name, nameMap);
        console.log("السيارة الموصى بها:", carNameDecoded);
    });