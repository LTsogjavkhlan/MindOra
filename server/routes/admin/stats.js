const Stat = require('../../models/Stat.js');
const createCrudRouter = require('./crudFactory.js');

const router = createCrudRouter(Stat, {
    listKey: 'stats',
    itemKey: 'stat',
    notFoundMessage: 'Тоон үзүүлэлт олдсонгүй.',
});

module.exports = router;
