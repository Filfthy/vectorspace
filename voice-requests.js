'use strict';

// REQUESTED VOICE LINES (v600)
//
// Speech for content added since v400 (route encounters, enforcers, diversions) that
// has no recording yet. audio.js checks each file at start-up and registers only the
// ones that exist in voices/, so dropping a correctly named mp3 in makes the line play
// with no code change. Until then the on-screen text and the older generic lines
// carry these moments. VOICE_REQUESTS.txt lists them in the style guide's format.
globalThis.AgentXVoiceRequests={
  // Route encounters (combatVoice on the encounter's fight stage).
  pirateBlockadeAhead:'Pirate blockade ahead. Break through.',
  mercenaryInterceptorsInbound:'Mercenary interceptors inbound.',
  bountyHuntersOnYourTail:'Bounty hunters on your tail.',
  // Enforcers from a network you are Hostile with.
  osdInterdictionYouAreFlagged:'OSD interdiction. You are flagged.',
  freeTraderHiredGuns:'Free Trader hired guns closing in.',
  redJackalHitSquad:'Red Jackal hit squad inbound.',
  helixSecurityDronesInbound:'Helix security drones inbound.',
  quickbiteRepoDronesInbound:'QuickBite repo drones inbound.',
  // v720 hijacked military drones.
  hijackedDronesDetected:'Hijacked military drones detected.',
  // Optional route diversions.
  distressBeaconDetected:'Distress beacon detected.',
  derelictCraftOffRoute:'Derelict craft off route.',
  civilianCraftUnderAttack:'Civilian craft under attack.',
  survivorsRecovered:'Survivors recovered.',
  itWasATrap:'It was a trap.',
  dormantDronesActivated:'Dormant drones activated.',
  civilianSafe:'Civilian safe.',
  civilianContactLost:'Civilian contact lost.',
  // v970: escape pods, smuggler caches, named aces and hijacked-drone stalls.
  escapePodSignal:'Escape pod signal detected.',
  podSurvivorRecovered:'Survivor recovered.',
  cargoCacheDetected:'Unmarked cargo cache detected.',
  aceContact:'Ace contact. Watch yourself.',
  aceDown:'Ace down.',
  loyaltyConflict:'Loyalty conflict detected.',
  // v1100: shield tenders.
  shieldTenderContact:'Shield tender detected. Take it out first.',
  // v1470: ghost constructs.
  ghostConstructsDetected:'Ghost constructs. Fire when they form.',
  // v1990: tonight's new enemies and jobs.
  minelayerDetected:'Minelayer. Kill it first.',
  convoyEscortStart:'Stay with the freighter.',
  convoySafe:'Convoy clear. Good work.',
  freighterLost:'Freighter lost.',
  hostilesInTheField:'Hostiles in the field.',
  coreSamplesDiveLow:'Dive low over each crater.',
  // v2060: the Customs Run.
  // v3061 (Dave: it needs voices to explain it better about flying through the gap).
  customsPicketAhead:'Customs scanner rings ahead. Fly through each ring between the lit beams. Going round counts as a scan.',
  customsScanned:'We have been scanned.',
  customsRingClear:'Clear. Next ring.',
  customsPicketClean:'Picket behind us. The cargo was never here.',
  customsInterceptorsInbound:'Interceptors inbound. They know what we carry.',
  // v3061: the fence ship the Customs Run now ends at.
  fenceAhead:'Jackal fence ahead. Get within range.',
  fenceRelease:'In range. Releasing the case.',
  // v3071: where a wreck job goes after the recorder (system-asteroid-wreck.js).
  headingToDeadDrop:'Heading to the dead drop.',
  headingToQuickBiteHub:'Heading to the QuickBite dispatch hub.',
  headingToOsdPicket:'Heading to the OSD picket.',
  headingToResolute:'Heading to the Resolute.',
  headingToHelixBiolab:'Heading to the Helix biolab.',
  // v3067: plains armour (plains-armour.js).
  armourPatrol:'Armour patrol on the plain.',
  jammerCrawler:'Jammer crawler. It is undoing your resets.',
  mastJammed:'Mast jammed.',
  fenceCaseDelivered:'Case delivered. No record, no questions.',
  // v2100: the Cargo Spill.
  cargoAdrift:'Cargo adrift. Scoop it up.',
  scavengersInbound:'Scavengers inbound.',
  // v2270: the swamp (Loose End's Node 42 run and the swamp relay jobs) never had speech.
  proceedToSwamp:'Proceed to the swamp.',
  followSwampCoordinates:'Follow the swamp coordinates.',
  monolithAhead:'Monolith ahead.',
  scanningMonolith:'Scanning the monolith.',
  monolithScanComplete:'Scan complete. Return the data to VOX.',
  // v2460: leaving the xeno nest after the regulator falls.
  xenoformsHostile:'Warning. The xenoforms have turned hostile.',
  xenoDestroyQueen:'Destroy the xeno queen.',
  // v3006: the plains side tasks (relay masts, survey points, crash sites, core samples).
  resetTheRelayMasts:'Reset the relay masts.',
  relayBackOnline:'Relay back online.',
  flyTheSurveyPoints:'Fly the survey points.',
  surveyPointLogged:'Survey point logged.',
  findTheCrashSites:'Find the crash sites.',
  recorderRecovered:'Recorder recovered.',
  coreSampleTaken:'Core sample taken.',
  // v3010: the canyon run on orange worlds.
  mesaAheadFlyTheCanyon:'Mesa ahead. Fly the canyon.',
  canyonWallsAreSolid:'Canyon walls are solid.',
  clearOfTheCanyon:'Clear of the canyon.',
  // v3016: the ground jobs (scan, pickup, recon).
  scanComplete:'Scan complete.',
  cargoCollected:'Cargo collected.',
  scanPointLogged:'Scan point logged.',
  // v3019: the crash field (Crash Recovery).
  scavengersAtTheCrashSites:'Scavengers at the crash sites.',
  clearTheScavengersFirst:'Clear the scavengers first.',
  scavengersDownScanTheWreck:'Scavengers down. Scan the wreck.',
  allRecordersRecovered:'All recorders recovered.',
  // v3031: straying off the job on the endless plains.
  leavingTheArea:'You are leaving the area.',
  backInTheArea:'Back in the area.',
  noEasterEggsThisWay:'There really are no easter eggs this way.',
  // v3035: the last marker of a field job, as the drone lifts off for the depot.
  allCoresTakenHeadingForTheDepot:'All cores taken. Heading for the depot.',
  // v3040: the data jobs end at lift-off, the readings sent by uplink.
  surveyCompleteReadingsSent:'Survey complete. Readings sent.',
  allRelaysOnlineLogsSent:'All relays online. Fault logs sent.',
  // v3041: the OSD picket fort's inspection lane.
  picketEnterTheInspectionLane:'Picket control. Enter the inspection lane. Weapons safe.',
  holdForSecurityScan:'Hold still for the security scan.',
  weaponsSafeNearThePicket:'Weapons safe near the picket.',
  scanClearEvidenceHatchOpen:'Scan clear. Evidence hatch open.',
  scanClearUplinkOpen:'Scan clear. Uplink open.',
  // v3046: hitting the OSD fort's cage outside the lane mouth.
  picketControlUseTheLane:'Picket control. Use the lane.',
  // v3075: the simulator missile step (consumables stage).
  tutorialFireMissile:'Hold the right mouse button to lock a drone, then press 1 to fire a homing missile.'
};
// Expected filename: the spoken text in lower case with spaces and punctuation removed.
globalThis.AgentXVoiceRequestFile=text=>String(text).toLowerCase().replace(/[^a-z0-9]/g,'')+'.mp3';
