// zig cc --target=wasm32-freestanding -O3 -fno-builtin -nostdlib -Wl,--strip-all -Wl,--no-entry -Wl,--export=decode -Wl,--export=__heap_base -Wl,--export-memory -o client/blocks.wasm codec/decode.c
#define BCDEC_IMPLEMENTATION
#define BCDEC_STATIC
#include "bcdec.h"
void decode(unsigned char *src,unsigned char *dst,int w,int h,int format){
 for (int y=0;y<h;y+=4)for(int x=0;x<w;x+=4){
   unsigned char *out=dst+(y*w+x)*4;
   switch(format){
     case 1:bcdec_bc1(src,out,w*4);break;
     case 2:bcdec_bc2(src,out,w*4);break;
     case 3:bcdec_bc3(src,out,w*4);break;
     case 7:bcdec_bc7(src,out,w*4);break;
   }
   src+=format==1?8:16;
 }
}
