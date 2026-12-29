import {processChannels,wav} from './engine.js';
self.onmessage=e=>{try{const {channels,sampleRate,settings}=e.data;const output=processChannels(channels,sampleRate,settings),buffer=wav(output,sampleRate);self.postMessage({ok:true,buffer},[buffer]);}catch(error){self.postMessage({ok:false,error:error.message});}};
