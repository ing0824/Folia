// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.5 · no shell, copy, delete or replace fallback.
#include <stdio.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <errno.h>
static int directory(int root, const char *relative) {
    int fd=dup(root);
    if(!*relative) return fd;
    char *parts=strdup(relative), *s=parts, *step;
    while((step=strsep(&s,"/"))){
        if(!*step || *step=='.'|| !strcasecmp(step,"FoliaSource") || !strcasecmp(step,"Trash"))return -1;
        int next=openat(fd,step,O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);
        close(fd);
        if(next<0)return -1;
        fd=next;
    }
    free(parts);
    return fd;
}
int main(int argc,char **argv){
    if(argc!=7 || !*argv[4] || strchr(argv[4],'/') || argv[4][0]=='.' || !strcasecmp(argv[4],"FoliaSource"))return 2;
    int root=open(argv[1],O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);
    if(root<0)return 3;
    int src=directory(root,argv[2]),dest=directory(root,argv[3]);
    struct stat a,b;
    if(src<0||dest<0||fstatat(src,argv[4],&a,AT_SYMLINK_NOFOLLOW)||!S_ISDIR(a.st_mode)||fstat(dest,&b))return 4;
    if(a.st_dev!=b.st_dev)return 5;
    if((unsigned long long)a.st_dev!=strtoull(argv[5],NULL,10)||a.st_ino!=strtoull(argv[6],NULL,10))return 6;
    if(!renameatx_np(src,argv[4],dest,argv[4],RENAME_EXCL))return 0;
    return errno==EEXIST?7:errno==EXDEV?5:8;
}
