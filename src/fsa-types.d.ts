// 本地补全 File System Access API 类型，不引入外部依赖包。
// 只声明本工具实际用到的方法，保持依赖白名单为零新增。

interface FileSystemPermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

interface FileSystemDirectoryHandle {
  queryPermission(descriptor?: FileSystemPermissionDescriptor): Promise<'granted' | 'prompt' | 'denied'>;
  requestPermission(descriptor?: FileSystemPermissionDescriptor): Promise<'granted' | 'prompt' | 'denied'>;
  entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
}
