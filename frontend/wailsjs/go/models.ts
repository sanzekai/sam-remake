export namespace library {
	
	export class Game {
	    appId: number;
	    name: string;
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
	        this.installDir = source["installDir"];
	        this.libraryDir = source["libraryDir"];
	        this.headerUrl = source["headerUrl"];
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

