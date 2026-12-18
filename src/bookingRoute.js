export function bookingFields(form){
 const {pickup,pickupText,dropoff,dropoffText,instructions,...other}=form
 return {...other,stops:[
   {place:pickup?.slice(6)??pickupText.trim(),kind:'pickup',hasInstructions:!!instructions.trim(),task:instructions.trim()||'Pickup'},
   {place:dropoff?.slice(6)??dropoffText.trim(),kind:'dropoff',task:'Drop off'}
 ]}
}
