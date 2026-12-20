import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { API_BASE_URL } from '../config';
import { PersonDetailsComponent } from './person-details.component';

describe('PersonDetailsComponent', () => {
  const people = API_BASE_URL + '/persons';
  const organizations = API_BASE_URL + '/organizations';
  const memberOf = people + '/7/organizations';
  const person = { id: 7, firstName: 'Test', lastName: 'Contact' };
  const org = { id: 8, name: 'Orion' };
  let fixture: ComponentFixture<PersonDetailsComponent>;
  let page: HTMLElement;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PersonDetailsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(PersonDetailsComponent);
    page = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  function render() {
    flushMicrotasks();
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
  }

  function open(id: string) {
    spyOn(TestBed.inject(ActivatedRoute).snapshot.paramMap, 'get').and.returnValue(id);
    render();
  }

  function loadPerson() {
    open('7');
    http.expectOne(organizations).flush({ _embedded: { organizations: [org] } });
    http.expectOne(people + '/7').flush(person);
    flushMicrotasks();
    http.expectOne(memberOf).flush({ _embedded: { organizations: [] } });
    render();
  }

  function click(selector: string) {
    page.querySelector<HTMLButtonElement>(selector)!.click();
    render();
  }

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('rejects invalid identifiers without sending a request', fakeAsync(() => {
    open('invalid');
    expect(page.querySelector('[role=alert]')).toBeTruthy();
    expect(page.querySelector('form')).toBeNull();
  }));

  it('prevents a failed read from turning into a creation', fakeAsync(() => {
    open('7');
    http.expectOne(organizations).flush({ _embedded: { organizations: [] } });
    http.expectOne(people + '/7').flush(null, {status: 404, statusText: 'Missing'});
    render();
    expect(page.querySelector('[role=alert]')).toBeTruthy();
    expect(page.querySelector('form')).toBeNull();
  }));

  it('labels every editor and allows creation even if the organization list is unavailable', fakeAsync(() => {
    open('new');
    http.expectOne(organizations).flush(null, {status: 500, statusText: 'Error'});
    render();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Unable to load organizations');
    const fields = page.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, textarea, select');
    expect(fields.length).toBe(6);
    fields.forEach(field => expect(field.labels?.length).toBe(1));
    expect(page.querySelectorAll('th').length).toBe(2);

    for (const key of ['firstName', 'lastName'] as const) {
      const field = page.querySelector<HTMLInputElement>('input[name=' + key + ']')!;
      field.value = person[key];
      field.dispatchEvent(new Event('input'));
    }
    render();
    click('[type=submit]');
    http.expectOne({method: 'POST', url: people}).flush(person);
    flushMicrotasks();
    http.expectOne(memberOf).flush({ _embedded: { organizations: [] } });
    render();
    expect(navigate).toHaveBeenCalledOnceWith(['persons', 7]);
  }));

  it('shows a safe failure message and keeps unsaved changes for retry', fakeAsync(() => {
    loadPerson();
    const last = page.querySelector<HTMLInputElement>('[name=lastName]')!;
    last.value = 'Changed';
    last.dispatchEvent(new Event('input'));
    click('[type=submit]');
    http.expectOne({method: 'PUT', url: people + '/7'}).flush('private data', {status: 500, statusText: 'Error'});
    render();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Unable to save');
    expect(page.textContent).not.toContain('private data');
    expect(last.value).toBe('Changed');
    click('[type=submit]');
    http.expectOne({method: 'PUT', url: people + '/7'}).flush({ ...person, lastName: 'Changed' });
    flushMicrotasks();
    http.expectOne(memberOf).flush({ _embedded: { organizations: [] } });
    render();
    expect(page.querySelector('[role=alert]')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  }));

  it('refreshes memberships only after a successful association change', fakeAsync(() => {
    loadPerson();
    const select = page.querySelector('select')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    render();
    click('button[aria-label="Add organization"]');
    const add = http.expectOne({method: 'PUT', url: organizations + '/8/persons'});
    expect(add.request.body).toBe(people + '/7');
    expect(add.request.headers.get('Content-Type')).toBe('text/uri-list');
    http.expectNone(memberOf);
    add.flush(null);
    flushMicrotasks();
    http.expectOne(memberOf).flush({ _embedded: { organizations: [org] } });
    render();
    expect(page.querySelector('a[href="/organizations/8"]')?.textContent).toContain('Orion');
    click('button[aria-label="Remove Orion"]');
    http.expectOne({method: 'DELETE', url: memberOf + '/8'}).flush(null, {status: 403, statusText: 'Forbidden'});
    render();
    expect(page.querySelector('[role=alert]')).toBeTruthy();
    http.expectNone(memberOf);
    click('button[aria-label="Remove Orion"]');
    http.expectOne({method: 'DELETE', url: memberOf + '/8'}).flush(null);
    flushMicrotasks();
    http.expectOne(memberOf).flush({ _embedded: { organizations: [] } });
    render();
    expect(page.querySelector('tbody tr')).toBeNull();
  }));

  it('returns to the dashboard after a completed deletion', fakeAsync(() => {
    loadPerson();
    click('button.is-danger');
    http.expectOne({method: 'DELETE', url: people + '/7'}).flush(null);
    render();
    expect(navigate).toHaveBeenCalledOnceWith(['']);
  }));
});
