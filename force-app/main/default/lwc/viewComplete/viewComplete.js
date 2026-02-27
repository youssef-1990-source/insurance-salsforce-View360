import { LightningElement, track } from 'lwc';
import { ShowToastEvent }          from 'lightning/platformShowToastEvent';
import getClient360View            from '@salesforce/apex/View360controller.getClient360View';
import searchClients               from '@salesforce/apex/View360controller.searchClients';

export default class InsuranceVehicle360View extends LightningElement {

    @track searchTerm    = '';
    @track searchResults = [];
    @track isSearching   = false;
    @track showResults   = false;
    @track noResults     = false;
    @track isLoading     = false;
    @track hasError      = false;
    @track errorMessage  = '';
    @track data360       = null;
    @track activeTab     = 'vehicles';

    searchTimer;

    // ── SEARCH ───────────────────────────────────────
    handleSearch(event) {
        this.searchTerm = event.target.value;
        clearTimeout(this.searchTimer);
        if (this.searchTerm.length >= 2) {
            this.isSearching = true;
            this.searchTimer = setTimeout(() => this.doSearch(), 350);
        } else {
            this.searchResults = [];
            this.showResults   = false;
            this.noResults     = false;
            this.isSearching   = false;
        }
    }

    async doSearch() {
        try {
            const raw = await searchClients({ searchTerm: this.searchTerm });
            // Add initials to each result for avatar display
            this.searchResults = raw.map(a => ({
                ...a,
                initials: this._initials(a.First_Name__c, a.Last_name__c, a.Name)
            }));
            this.noResults   = this.searchResults.length === 0;
            this.showResults = true;
        } catch (e) {
            this.searchResults = [];
            this.noResults     = true;
            this.showResults   = true;
        } finally {
            this.isSearching = false;
        }
    }

    async selectClient(event) {
        const clientId      = event.currentTarget.dataset.id;
        this.showResults    = false;
        this.searchTerm     = '';
        this.activeTab      = 'vehicles';
        this.isLoading      = true;
        this.hasError       = false;
        this.data360        = null;

        try {
            const raw = await getClient360View({ clientId });

            // ── Enrich vehicles with computed display properties ──
            const enrichedVehicles = (raw.vehicles || []).map(v => ({
                ...v,
                brandModel      : [v.Brand__c, v.Model__c].filter(Boolean).join(' ') || 'N/A',
                safePlate       : v.Plate_Number__c || v.VIN__c || '—',
                safeFuel        : v.Fuel_Type__c || '—',
                safeCylinder    : v.Cylinder__c ? v.Cylinder__c + ' CV' : '—',
                safePassengers  : v.Number_of_Passengers__c || '—',
                safeUsage       : v.Vehicle_Usage__c || '—',
                safeColor       : v.Color__c || '—',
                safeDate        : v.Start_Date_of_Circulation__c
                                    ? new Date(v.Start_Date_of_Circulation__c).toLocaleDateString('fr-MA')
                                    : '—',
                // FIX: use Current_Value__c (queried field)
                valueFormatted  : v.Current_Value__c
                                    ? new Intl.NumberFormat('fr-MA').format(v.Current_Value__c) + ' MAD'
                                    : '—',
                isNewLabel      : v.Is_New__c ? 'Neuf' : 'Occasion',
                isNewClass      : v.Is_New__c ? 'badge badge--new' : 'badge badge--used'
            }));

            // ── Enrich contracts ──
            const enrichedContracts = (raw.contracts || []).map(c => ({
                ...c,
                vehicleLabel   : c.Vehicle__r
                                    ? [c.Vehicle__r.Brand__c, c.Vehicle__r.Model__c].filter(Boolean).join(' ')
                                    : '—',
                policyNumber   : c.Policy__r ? c.Policy__r.Policy_Number__c : '—',
                contactName    : c.Contact__r ? c.Contact__r.Name : '—',
                premiumFormatted: c.Premium__c
                                    ? new Intl.NumberFormat('fr-MA').format(c.Premium__c) + ' MAD'
                                    : '—',
                statusClass    : c.Status__c === 'Active' ? 'badge badge--active' : 'badge badge--expired'
            }));

            // ── Enrich policies ──
            const enrichedPolicies = (raw.policies || []).map(p => ({
                ...p,
                policyNum   : p.Policy_Number__c || p.Name || '—',
                vehicleName : p.Vehicle__r ? p.Vehicle__r.Name : '—',
                statusClass : p.Status__c === 'Active' ? 'badge badge--active' : 'badge badge--neutral'
            }));

            this.data360 = {
                ...raw,
                vehicles  : enrichedVehicles,
                contracts : enrichedContracts,
                policies  : enrichedPolicies
            };

        } catch (e) {
            this.hasError     = true;
            this.errorMessage = e.body?.message || e.message || 'Erreur de chargement';
            this.dispatchEvent(new ShowToastEvent({
                title: 'Erreur', message: this.errorMessage, variant: 'error'
            }));
        } finally {
            this.isLoading = false;
        }
    }

    // ── TABS ─────────────────────────────────────────
    showVehicles()  { this.activeTab = 'vehicles'; }
    showContracts() { this.activeTab = 'contracts'; }
    showPolicies()  { this.activeTab = 'policies'; }
    showDriver()    { this.activeTab = 'driver'; }

    get isTabVehicles()  { return this.activeTab === 'vehicles'; }
    get isTabContracts() { return this.activeTab === 'contracts'; }
    get isTabPolicies()  { return this.activeTab === 'policies'; }
    get isTabDriver()    { return this.activeTab === 'driver'; }

    get tabClassVehicles()  { return this._tabClass('vehicles'); }
    get tabClassContracts() { return this._tabClass('contracts'); }
    get tabClassPolicies()  { return this._tabClass('policies'); }
    get tabClassDriver()    { return this._tabClass('driver'); }

    _tabClass(tab) {
        return this.activeTab === tab ? 'tab-btn tab-btn--active' : 'tab-btn';
    }

    // ── GETTERS ──────────────────────────────────────
    get hasVehicles()  { return (this.data360?.vehicles?.length  || 0) > 0; }
    get hasContracts() { return (this.data360?.contracts?.length || 0) > 0; }
    get hasPolicies()  { return (this.data360?.policies?.length  || 0) > 0; }

    get clientInitials() {
        if (!this.data360?.client) return '?';
        return this._initials(
            this.data360.client.First_Name__c,
            this.data360.client.Last_name__c,
            this.data360.client.Name
        );
    }

    get driverInitials() {
        if (!this.data360?.driver) return '?';
        return this._initials(
            this.data360.driver.FirstName,
            this.data360.driver.LastName,
            null
        );
    }

    get totalValueFormatted() {
        const v = this.data360?.totalValue || 0;
        return new Intl.NumberFormat('fr-MA').format(v) + ' MAD';
    }

    // ── HELPERS ──────────────────────────────────────
    _initials(first, last, fallback) {
        if (first && last) return (first[0] + last[0]).toUpperCase();
        if (fallback) {
            const p = fallback.trim().split(' ');
            return p.length >= 2 ? (p[0][0] + p[1][0]).toUpperCase() : fallback.substring(0, 2).toUpperCase();
        }
        return '?';
    }
}