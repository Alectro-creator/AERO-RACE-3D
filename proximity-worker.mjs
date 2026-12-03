import {spatial} from './proximity.mjs';
self.onmessage=({data:{points,start,end}})=>self.postMessage(spatial(points,start,end));
