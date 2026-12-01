export namespace backup {
	
	export class RestorePreview {
	    filePath: string;
	    appId: number;
	    exportedAt: string;
	    toUnlock: number;
	    toLock: number;
	    statsToChange: number;
	    totalDiffs: number;
	
	    static createFrom(source: any = {}) {
	        return new RestorePreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.filePath = source["filePath"];
	        this.appId = source["appId"];
	        this.exportedAt = source["exportedAt"];
	        this.toUnlock = source["toUnlock"];
	        this.toLock = source["toLock"];
	        this.statsToChange = source["statsToChange"];
	        this.totalDiffs = source["totalDiffs"];
	    }
	}

}

export namespace idler {
	
	export class IdlerSession {
	    appId: number;
	    startTime: number;
	    durationSec: number;
	    pid: number;
	
	    static createFrom(source: any = {}) {
	        return new IdlerSession(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.appId = source["appId"];
	        this.startTime = source["startTime"];
	        this.durationSec = source["durationSec"];
	        this.pid = source["pid"];
	    }
	}

}

export namespace library {
	
	export class Game {
	    appId: number;
	    name: string;
	    isInstalled: boolean;
	    installDir: string;
	    libraryDir: string;
	    headerUrl: string;
	
	    static createFrom(source: any = {}) {
	        return new Game(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.appId = source["appId"];
	        this.name = source["name"];
	        this.isInstalled = source["isInstalled"];
	        this.installDir = source["installDir"];
	        this.libraryDir = source["libraryDir"];
	        this.headerUrl = source["headerUrl"];
	    }
	}

}

export namespace scheduler {
	
	export class QueueItem {
	    achievementId: string;
	    name: string;
	    description: string;
	    rarityPercent: number;
	    plannedDelaySec: number;
	    targetTimestamp: number;
	    status: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new QueueItem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.achievementId = source["achievementId"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.rarityPercent = source["rarityPercent"];
	        this.plannedDelaySec = source["plannedDelaySec"];
	        this.targetTimestamp = source["targetTimestamp"];
	        this.status = source["status"];
	        this.error = source["error"];
	    }
	}
	export class SchedulerConfig {
	    baseDelayMinutes: number;
	    randomJitterSeconds: number;
	    multiPhasePauseAfter: number;
	    multiPhasePauseHours: number;
	
	    static createFrom(source: any = {}) {
	        return new SchedulerConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.baseDelayMinutes = source["baseDelayMinutes"];
	        this.randomJitterSeconds = source["randomJitterSeconds"];
	        this.multiPhasePauseAfter = source["multiPhasePauseAfter"];
	        this.multiPhasePauseHours = source["multiPhasePauseHours"];
	    }
	}
	export class QueueSnapshot {
	    appId: number;
	    config: SchedulerConfig;
	    items: QueueItem[];
	    running: boolean;
	    paused: boolean;
	    currentItemId: string;
	    remainingSeconds: number;
	    etaTimestamp: number;
	    completedCount: number;
	    totalCount: number;
	
	    static createFrom(source: any = {}) {
	        return new QueueSnapshot(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.appId = source["appId"];
	        this.config = this.convertValues(source["config"], SchedulerConfig);
	        this.items = this.convertValues(source["items"], QueueItem);
	        this.running = source["running"];
	        this.paused = source["paused"];
	        this.currentItemId = source["currentItemId"];
	        this.remainingSeconds = source["remainingSeconds"];
	        this.etaTimestamp = source["etaTimestamp"];
	        this.completedCount = source["completedCount"];
	        this.totalCount = source["totalCount"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace service {
	
	export class AchievementChange {
	    id: string;
	    unlock: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AchievementChange(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.unlock = source["unlock"];
	    }
	}
	export class ActiveSession {
	    appId: number;
	    gameName: string;
	
	    static createFrom(source: any = {}) {
	        return new ActiveSession(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.appId = source["appId"];
	        this.gameName = source["gameName"];
	    }
	}
	export class GameSessionData {
	    appId: number;
	    achievements: steam.Achievement[];
	    stats: steam.StatDefinition[];
	
	    static createFrom(source: any = {}) {
	        return new GameSessionData(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.appId = source["appId"];
	        this.achievements = this.convertValues(source["achievements"], steam.Achievement);
	        this.stats = this.convertValues(source["stats"], steam.StatDefinition);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class StatChange {
	    id: string;
	    type: string;
	    intValue: number;
	    floatValue: number;
	
	    static createFrom(source: any = {}) {
	        return new StatChange(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.type = source["type"];
	        this.intValue = source["intValue"];
	        this.floatValue = source["floatValue"];
	    }
	}

}

export namespace steam {
	
	export class Achievement {
	    id: string;
	    name: string;
	    description: string;
	    isUnlocked: boolean;
	    unlockTime: number;
	    globalPercent: number;
	    hidden: boolean;
	    iconUrl: string;
	    iconGrayUrl: string;
	
	    static createFrom(source: any = {}) {
	        return new Achievement(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.isUnlocked = source["isUnlocked"];
	        this.unlockTime = source["unlockTime"];
	        this.globalPercent = source["globalPercent"];
	        this.hidden = source["hidden"];
	        this.iconUrl = source["iconUrl"];
	        this.iconGrayUrl = source["iconGrayUrl"];
	    }
	}
	export class StatDefinition {
	    id: string;
	    displayName: string;
	    type: string;
	    intValue: number;
	    floatValue: number;
	    minValue: number;
	    maxValue: number;
	    incrementOnly: boolean;
	    permission: number;
	
	    static createFrom(source: any = {}) {
	        return new StatDefinition(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.displayName = source["displayName"];
	        this.type = source["type"];
	        this.intValue = source["intValue"];
	        this.floatValue = source["floatValue"];
	        this.minValue = source["minValue"];
	        this.maxValue = source["maxValue"];
	        this.incrementOnly = source["incrementOnly"];
	        this.permission = source["permission"];
	    }
	}

}

