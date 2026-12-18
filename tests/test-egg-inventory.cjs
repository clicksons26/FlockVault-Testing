const assert=require('node:assert/strict'),{whole,localDay}=require('../egg-inventory.js');
assert(whole('0'));assert(whole('1000000'));assert(!whole('1000001'));assert(!whole('-2'));assert(!whole('1.2'));assert(!whole(''));assert(!whole('0',1));assert(whole('1',1));assert(/^\d{4}-\d{2}-\d{2}$/.test(localDay()));
console.log('Egg quantity and date validation passed');
