import { initializeApp } from 'firebase-admin/app';
import { setGlobalOptions } from 'firebase-functions/v2';
import { REGION } from './config';

initializeApp();
setGlobalOptions({ region: REGION, maxInstances: 10 });

export { onItemWritten } from './history';
export { onItemOutOfStock } from './notify';
export { purgeTrash } from './purge';
export { createSpace, joinSpace } from './spaces';
