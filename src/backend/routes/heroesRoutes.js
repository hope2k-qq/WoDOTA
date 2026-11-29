const express = require('express');
const router = express.Router();
const heroesController = require('../controllers/heroesController');
const checkPassword = require('../middleware/auth');

router.get('/heroes', (req, res) => {
    res.set({
        'Cache-Control': 'public, max-age=31536000, immutable'
    });

    heroesController.getHeroes(req, res);
});
router.get('/hero-attribute/:name', heroesController.getHeroAttribute);
router.get('/hero/:id', heroesController.getHeroData);
router.post('/create-hero-build', heroesController.createHeroBuild);
router.get('/hero-build/:id', heroesController.getHeroBuild);
router.get('/heroesAllData/:lang', checkPassword, (req, res) => {
    const lang = req.params.lang || 'en';
    heroesController.getAllHeroesData(req, res, lang);
});
router.get('/hero-data/:lang/:name', heroesController.getHeroDataByLang);
router.get('/hero-changes/:lang/:name', heroesController.getHeroChangesByLang);
router.get('/heroesAllDataJson/:lang', (req, res) => {
    const lang = req.params.lang || 'en';
    res.set({
        'Cache-Control': 'no-cache'
    });
    heroesController.getAllHeroesDataJson(req, res, lang);
});
router.get('/heroesAbilities/generate', checkPassword, heroesController.generateHeroesAbilities);

module.exports = router;