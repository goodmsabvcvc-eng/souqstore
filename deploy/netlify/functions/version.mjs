import handler from '../../../api/version.js';
import {netlifyBridge} from '../bridge.mjs';
export const config={path:'/api/version'};
export default netlifyBridge(handler,{required:[]});
