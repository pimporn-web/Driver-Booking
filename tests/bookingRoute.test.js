import test from 'node:test'
import assert from 'node:assert/strict'
import {bookingFields} from '../src/bookingRoute.js'

test('saved pickup and manual destination with no instructions',()=>{
 const payload=bookingFields({pickup:'place:Office',dropoffText:'  Home ',phone:'0800000000',instructions:' '})
 assert.deepEqual(payload.stops.map(s=>s.place),['Office','Home'])
 assert.equal(payload.stops[0].hasInstructions,false)
 assert.ok(payload.stops.every(s=>s.task.length>0))
 assert.equal(payload.phone,'0800000000')
})
test('custom pickup, saved destination and optional instructions',()=>{
 const {stops}=bookingFields({pickupText:'Lobby',dropoff:'place:Station',instructions:'  Call on arrival '})
 assert.deepEqual(stops.map(s=>s.place),['Lobby','Station'])
 assert.equal(stops[0].task,'Call on arrival')
 assert.equal(stops[0].hasInstructions,true)
})
