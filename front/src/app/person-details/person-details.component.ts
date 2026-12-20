import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { FormAction } from '../form-action';
import { Person, PersonService } from '../person.service';
import { Organization, OrganizationService } from '../organization.service';

@Component({
  selector: 'app-person-details',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './person-details.component.html',
  styleUrl: './person-details.component.css'
})
export class PersonDetailsComponent implements OnInit {
  person: Person = {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    bio: '',
    createdAt: new Date(),
    organizations: [],
  };

  organizations: Organization[] = [];
  selectedOrganization: Organization | null = null;
  isNew = false;
  loadFailed = false;
  organizationsUnavailable = false;
  readonly action = new FormAction();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly personService: PersonService,
    private readonly organizationService: OrganizationService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('personId');
    this.isNew = id === 'new';
    if (!this.isNew) {
      if (!id || !/^\d+$/.test(id)) {
        this.loadFailed = true;
        return;
      }
      this.personService.fetchById(Number(id))
        .then(person => this.person = person)
        .catch(() => this.loadFailed = true);
    }
    this.organizationService.fetchAll()
      .then(orgs => this.organizations = orgs)
      .catch(() => this.organizationsUnavailable = true);
  }

  savePerson() {
    return this.action.run('Unable to save the person.', async () => {
      this.person = await this.personService.save({ ...this.person });
      if (this.isNew) {
        this.isNew = false;
        await this.router.navigate(['persons', this.person.id]);
      }
    });
  }

  deletePerson() {
    const id = this.person.id;
    if (id === undefined) return;
    return this.action.run('Unable to delete the person.', async () => {
      await this.personService.deleteById(id);
      await this.router.navigate(['']);
    });
  }

  addSelectedOrganization() {
    const personId = this.person.id;
    const orgId = this.selectedOrganization?.id;
    if (orgId === undefined || personId === undefined) return;
    return this.action.run('Unable to update the organization list.', async () => {
      await this.organizationService.addPerson(orgId, personId);
      this.selectedOrganization = null;
      this.person.organizations = await this.personService.fetchPersonOrganizations(personId);
    });
  }

  removeOrganization(org: Organization) {
    const personId = this.person.id;
    const orgId = org.id;
    if (orgId === undefined || personId === undefined) return;
    return this.action.run('Unable to update the organization list.', async () => {
      await this.organizationService.removePerson(orgId, personId);
      this.person.organizations = await this.personService.fetchPersonOrganizations(personId);
    });
  }
}
