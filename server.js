//  Importar los paquetes
const express = require('express');
const axios = require('axios'); // <-- ¡Usaremos este para todo!
const cors = require('cors');
const fs = require('fs');
require('dotenv').config(); 
// (¡Ya no necesitamos 'libretranslate'!)

// ===============================================================
// CARGAR EL DICCIONARIO
// ===============================================================
const diccionarioJSON = fs.readFileSync('./diccionario.json', 'utf8');
const diccionario = JSON.parse(diccionarioJSON);
console.log(`✅ Diccionario cargado con ${Object.keys(diccionario).length} ingredientes.`);

// ===============================================================
// FUNCIÓN DE TRADUCCIÓN (Ingredientes)
// ===============================================================
function traducirIngredientes(ingredientesEnEspanol) {
    const ingredientesTraducidos = ingredientesEnEspanol.map(ingrediente => {
        const ingredienteLimpio = ingrediente.toLowerCase().trim();
        return diccionario[ingredienteLimpio] || ingredienteLimpio;
    });
    return ingredientesTraducidos;
}

// ===============================================================
// CONFIGURACIÓN DEL SERVIDOR
// ===============================================================
const app = express();
app.use(cors());
const port = 3001;

// ===============================================================
// RUTA 1: BUSCAR RECETAS
// ===============================================================
app.get('/api/recipes', async (req, res) => {
    
    try {
        const ingredientsQuery = req.query.ingredients;
        if (!ingredientsQuery) {
            return res.status(400).json({ error: 'Faltan ingredientes' });
        }
        const ingredientesEnEspanol = ingredientsQuery.split(',');
        const ingredientesTraducidosArray = traducirIngredientes(ingredientesEnEspanol);
        const ingredients = ingredientesTraducidosArray.join(',');

        console.log(`Traducido: '${ingredientsQuery}' -> '${ingredients}'`);

        const spoonacularResponse = await axios.get('https://api.spoonacular.com/recipes/findByIngredients', {
            params: {
                ingredients: ingredients,
                apiKey: process.env.API_KEY,
                number: 6,          
                ranking: 2,
                language: 'es'
            }
        });

        res.json(spoonacularResponse.data);

    } catch (error) {
        console.error("Error en /api/recipes:", error.message);
        res.status(500).json({ error: 'Error al contactar la API de Spoonacular' });
    }
});

// ===============================================================
// RUTA 2: OBTENER DETALLES (¡TRADUCCIÓN CON AXIOS!)
// ===============================================================
app.get('/api/recipe/:id', async (req, res) => {
    try {
        const recipeId = req.params.id;
        
        // 1. Obtenemos los datos de Spoonacular
        const response = await axios.get(`https://api.spoonacular.com/recipes/${recipeId}/information`, {
            params: {
                apiKey: process.env.API_KEY,
                includeNutrition: false,
                language: 'es'
            }
        });

        // 2. Extraemos los datos originales
        const data = response.data;
        let instructions = data.instructions;
        let translatedInstructions = instructions; // Por defecto, dejamos el original

        // 3. <--- ¡NUEVA TRADUCCIÓN CON AXIOS!
        // Si hay instrucciones...
        if (instructions) {
            console.log("Traduciendo instrucciones...");
            try {
                // Llamamos a la API de LibreTranslate usando AXIOS
                const translateResponse = await axios.post('https://libretranslate.de/translate', {
                    q: instructions, // El texto a traducir
                    source: 'en',    // Desde inglés
                    target: 'es'     // Hacia español
                });
                
                // Guardamos el texto traducido
                translatedInstructions = translateResponse.data.translatedText;
                console.log("¡Traducción completada!");

            } catch (translateError) {
                console.error("Error de traducción:", translateError.message);
                // Si falla, no pasa nada, 'translatedInstructions'
                // simplemente se quedará con el texto en inglés original.
            }
        }

        // 4. Verificación de seguridad (por si venía vacío desde el inicio)
        if (!translatedInstructions || translatedInstructions.trim() === "") {
            console.log("No se encontraron instrucciones. Enviando mensaje alternativo.");
            translatedInstructions = "<p>No se encontraron instrucciones de preparación para esta receta.</p><p>¡Te recomendamos visitar el enlace de la <b>Receta Original</b>!</p>";
        }

        // 5. Preparamos la respuesta final
        const recipeDetails = {
            id: data.id,
            title: data.title,
            image: data.image,
            instructions: translatedInstructions, // <-- ¡Usamos la variable traducida!
            sourceUrl: data.sourceUrl
        };
        
        // 6. Enviamos los detalles al front-end
        res.json(recipeDetails);

    } catch (error) {
        console.error("Error en /api/recipe/:id:", error.message);
        res.status(500).json({ error: 'Error al obtener detalles de la receta' });
    }
});


// ===============================================================
// Encender el servidor (SIEMPRE AL FINAL)
// ===============================================================
app.listen(port, () => {
    console.log(`🚀 Servidor Gastro-Matrix corriendo en http://localhost:${port}`);
});