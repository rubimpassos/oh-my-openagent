interface InvalidatePackageOptions {
    acceptedPackageNames?: readonly string[];
    cacheDir?: string;
    defaultPackageName?: string;
    userConfigDir?: string;
}
export declare function invalidatePackage(packageName?: string, options?: InvalidatePackageOptions): boolean;
export {};
