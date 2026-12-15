import {getOfflineOrder,putOfflineOrder,removeOfflineOrder,offlinePage,getStage,putStage,stagePage,finishStage,getOfflinePayment,finishOfflinePayment} from "./offline-store.js";
import {getUser,membership,newInternalOrder,orderById,advanceOrder,recordPayment} from "./client.js";
import {createSyncEngine} from "./offline-sync-engine.js";
export const {syncAllowed,authorizeSync,syncOrder,syncStage,syncReady,syncPayment}=createSyncEngine({getOfflineOrder,putOfflineOrder,removeOfflineOrder,offlinePage,getStage,putStage,stagePage,finishStage,getOfflinePayment,finishOfflinePayment,getUser,membership,newInternalOrder,orderById,advanceOrder,recordPayment});
