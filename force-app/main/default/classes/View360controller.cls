public with sharing class View360controller {

    public class Wrapper360 {
        @AuraEnabled public Account                      client         { get; set; }
        @AuraEnabled public Contact                      driver         { get; set; }
        @AuraEnabled public List<Vehicle__c>             vehicles       { get; set; }
        @AuraEnabled public List<Inssurance_Contract__c> contracts      { get; set; }
        @AuraEnabled public List<Policy__c>              policies       { get; set; }
        @AuraEnabled public Integer                      totalVehicles  { get; set; }
        @AuraEnabled public Integer                      totalContracts { get; set; }
        @AuraEnabled public Decimal                      totalValue     { get; set; }
    }

    @AuraEnabled(cacheable=true)
    public static Wrapper360 getClient360View(Id clientId) {
        try {
            Wrapper360 w = new Wrapper360();

            w.client = [
                SELECT Id, Name,
                       First_Name__c,
                       Last_name__c,
                       Phone,
                       BillingCity,
                       RecordType.Name,
                       RecordType.DeveloperName
                FROM Account
                WHERE Id = :clientId
                LIMIT 1
            ];

            List<Contact> contacts = [
                SELECT Id, FirstName, LastName,
                       City__c,
                       Identity_Card__c,
                       Driver_License__c,
                       Category_License__c,
                       AccountId
                FROM Contact
                WHERE AccountId = :clientId
                LIMIT 1
            ];
            w.driver = contacts.isEmpty() ? null : contacts[0];

            w.vehicles = [
                SELECT Id, Name,
                       Brand__c,
                       Model__c,
                       Make__c,
                       Fuel_Type__c,
                       Is_New__c,
                       Cylinder__c,
                       Number_of_Passengers__c,
                       Start_Date_of_Circulation__c,
                       Color__c,
                       VIN__c,
                       Plate_Number__c,
                       Body_Type__c,
                       Vehicle_Usage__c,
                       Current_Value__c,
                       Trailer__c
                FROM Vehicle__c
                WHERE Account__c = :clientId
                ORDER BY Start_Date_of_Circulation__c DESC NULLS LAST
            ];

            w.policies = [
                SELECT Id, Name,
                       Policy_Number__c,
                       Account__c,
                       Vehicle__c, Vehicle__r.Name,
                       Status__c
                FROM Policy__c
                WHERE Account__c = :clientId
                ORDER BY Name DESC
            ];

            w.contracts = [
                SELECT Id, Name,
                       Account__c,  Account__r.Name,
                       Contact__c,  Contact__r.Name,
                       Vehicle__c,  Vehicle__r.Name,
                                    Vehicle__r.Brand__c, Vehicle__r.Model__c,
                       Policy__c,   Policy__r.Name, Policy__r.Policy_Number__c,
                       Premium__c,
                       Status__c
                FROM Inssurance_Contract__c
                WHERE Account__c = :clientId
                ORDER BY Name DESC
            ];

            w.totalVehicles  = w.vehicles.size();
            w.totalContracts = w.contracts.size();
            w.totalValue     = 0;
            for (Vehicle__c v : w.vehicles) {
                // FIX: use Current_Value__c (queried) instead of Value__c (not queried)
                if (v.Current_Value__c != null) w.totalValue += v.Current_Value__c;
            }

            return w;

        } catch (Exception e) {
            throw new AuraHandledException('Erreur 360°: ' + e.getMessage());
        }
    }

    @AuraEnabled(cacheable=true)
    public static List<Account> searchClients(String searchTerm) {
        if (String.isBlank(searchTerm) || searchTerm.length() < 2) {
            return new List<Account>();
        }
        String q = '%' + String.escapeSingleQuotes(searchTerm) + '%';
        return [
            SELECT Id, Name,
                   First_Name__c,
                   Last_name__c,
                   Phone,
                   RecordType.Name
            FROM Account
            WHERE (Name          LIKE :q
                OR First_Name__c LIKE :q
                OR Last_name__c  LIKE :q
                OR Phone         LIKE :q)
            ORDER BY Name
            LIMIT 20
        ];
    }

    @AuraEnabled(cacheable=true)
    public static List<Inssurance_Contract__c> getContractsByVehicle(Id vehicleId) {
        return [
            SELECT Id, Name,
                   Status__c,
                   Premium__c,
                   Policy__c,  Policy__r.Policy_Number__c,
                   Account__c, Account__r.Name,
                   Contact__c, Contact__r.Name
            FROM Inssurance_Contract__c
            WHERE Vehicle__c = :vehicleId
            ORDER BY Name DESC
        ];
    }

    @AuraEnabled(cacheable=true)
    public static Map<String, Object> getAgentDashboardStats() {
        Map<String, Object> stats = new Map<String, Object>();
        stats.put('totalClients',   [SELECT COUNT() FROM Account
                                     WHERE RecordType.DeveloperName IN ('Particulier', 'Professionnel')]);
        stats.put('totalContracts', [SELECT COUNT() FROM Inssurance_Contract__c
                                     WHERE Status__c = 'Active']);
        stats.put('totalVehicles',  [SELECT COUNT() FROM Vehicle__c]);
        return stats;
    }
}