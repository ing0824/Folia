// Modified by the Folia project, 2026-12-31. See CHANGES.
// Offline preview. Write bytes only to a newly created regular file under <project>/AI.
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <sys/stat.h>
#include <stdlib.h>
#include <string.h>
int main(int argc,char **argv){
 if(argc!=5||argv[2][0]=='.'||!argv[2][0]||strpbrk(argv[2],"/\\:"))return 1;
 int root=open(argv[1],O_DIRECTORY|O_NOFOLLOW|O_RDONLY);
 struct stat s;
 if(root<0||fstat(root,&s)||s.st_ino!=strtoull(argv[3],NULL,10)||s.st_dev!=strtol(argv[4],NULL,10))return 2;
 int created=mkdirat(root,"AI",0700)==0;
 if(!created&&errno!=EEXIST)return 3;
 int dir=openat(root,"AI",O_DIRECTORY|O_NOFOLLOW|O_RDONLY);
 if(dir<0)return 4;
 const char *marker=".folia-materials-v1";
 if(created){
  int fd=openat(dir,marker,O_CREAT|O_WRONLY|O_EXCL|O_NOFOLLOW,0600);
  if(fd<0)return 8;
  close(fd);
 }
 struct stat m;
 if(fstatat(dir,marker,&m,AT_SYMLINK_NOFOLLOW)||!S_ISREG(m.st_mode)||m.st_nlink!=1||m.st_size!=0)return 8;
 int out=openat(dir,argv[2],O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW,0600);
 if(out<0)return errno==EEXIST?5:6;
 char buf[65536];ssize_t n;int fail=0;
 while((n=read(STDIN_FILENO,buf,sizeof(buf)))>0){
  ssize_t pos=0;
  while(pos<n){ssize_t k=write(out,buf+pos,n-pos);if(k<1){fail=1;break;}pos+=k;}
  if(fail)break;
 }
 if(n<0||fsync(out))fail=1;
 if(close(out))fail=1;
 if(fail){unlinkat(dir,argv[2],0);return 7;}
 return 0;
}
